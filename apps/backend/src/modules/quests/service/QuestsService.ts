import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentReference,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { ReputationModuleDependencies } from "#src/modules/reputation/index";
import type { QuestPrerequisiteDto, QuestRewardsDto } from "#src/modules/quests/domain/dto/BaseQuestDto";
import type { CreateQuestDto } from "#src/modules/quests/domain/dto/CreateQuestDto";
import {
  type QuestNamed,
  questParts,
  type QuestRefDto,
  type ResponseQuestFullDto,
  type ResponseQuestPlayerDto,
  type ResponseQuestStateDto,
  toQuestFullResponse,
  toQuestPlayerResponse,
} from "#src/modules/quests/domain/dto/ResponseQuestDto";
import type { ChangeQuestStateDto, UpdateQuestDto } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import { QUEST_OUTCOMES } from "#src/modules/quests/domain/entities/QuestsTable";
import type { QuestRow, QuestsRepository, QuestWithAsset } from "#src/modules/quests/domain/repository/QuestsRepository";
import { createTrackedQuest, type TrackedQuest } from "#src/modules/quests/history/TrackedQuest";

const NOT_FOUND = "Quest not found";

/** Fields of the asset that quests show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/** Which content a reader may see named; `null` for the full view, where everything is named. */
type Readable = ((asset: AssetRow) => boolean) | null;

type Outcome = (typeof QUEST_OUTCOMES)[number];

const isOutcome = (state: string): state is Outcome => (QUEST_OUTCOMES as readonly string[]).includes(state);

/** Content that can hand a quest out or take it in. */
const PARTIES = ["NPC", "FACTION"];
/** Content the group can have a reputation with. */
const REPUTATION_SUBJECTS = ["FACTION", "NPC", "LOCATION"];

/** The types of quests for the shared write use cases (`CreateContentUseCase` …). */
export type QuestContent = {
  path: { campaignId: string; questId: string };
  found: QuestWithAsset;
  record: QuestWithAsset;
  create: CreateQuestDto;
  update: UpdateQuestDto;
};

/** Content a quest names that must exist when it is written (not references: it stays archivable). */
type NamedCheck = { assetId: string; path: (string | number)[]; types: readonly string[]; active?: boolean };

/**
 * The quests of a campaign, each an asset of type `QUEST` (`STORY` content: players learn of a quest
 * through a content share). The asset holds name, summary and status, the quest row its kind, the
 * game's state, giver, place, goals, prerequisites, items and rewards. Reaching an outcome books the
 * reputation changes named for it, leaving it takes them back.
 */
export class QuestsService {
  public readonly trackedQuest: TrackedQuest;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<QuestContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: QuestsRepository,
    public readonly assets: PublicService<AssetsService>,
    private readonly reputation: ReputationModuleDependencies["service"],
    private readonly campaignAccess: CampaignAccessPort,
  ) {
    this.trackedQuest = createTrackedQuest({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived quests cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<QuestContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignQuest(db, path),
      create: (scope, owner, command) => this.createQuest(scope, owner, command),
      update: (scope, change) => this.updateQuest(scope, change),
      reload: (db, found) => this.requireQuest(db, found.quest.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** For conditions at the game table: the state of each of these quests, by asset; unknown ones are missing. */
  async statesOf(campaignId: string, assetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, QuestRow["state"]>> {
    const found = await this.repository.findByAssetIds(db, assetIds);

    return new Map(
      [...found].flatMap(([assetId, { quest }]) => (quest.campaignId === campaignId ? [[assetId, quest.state] as const] : [])),
    );
  }

  async requireQuest(db: AppDatabase, questId: string): Promise<QuestWithAsset> {
    const found = await this.repository.findById(db, questId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A quest of the campaign; those of other campaigns are 404. */
  async requireCampaignQuest(db: AppDatabase, path: { campaignId: string; questId: string }): Promise<QuestWithAsset> {
    const found = await this.requireQuest(db, path.questId);

    if (found.quest.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A quest of the campaign the viewer reads: all for the full view, shared active ones for players. */
  async requireReadableQuest(
    access: ContentAccess,
    path: { campaignId: string; questId: string },
    db: AppDatabase = this.db,
  ): Promise<QuestWithAsset> {
    const found = await this.requireCampaignQuest(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND);

    return found;
  }

  /** The quests the viewer reads (`archived`: the archived ones instead), by name. */
  async list(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; assetId?: string | undefined; involvedAssetId?: string | undefined },
    db: AppDatabase = this.db,
  ): Promise<QuestWithAsset[]> {
    // A player learns nothing about content they don't read through the filter.
    if (input.involvedAssetId && !access.isFullView) {
      const involved = await this.assets.findMany([input.involvedAssetId], db);
      const readable = await access.readableIds("READ", [...involved.values()]);

      if (!readable.has(input.involvedAssetId)) {
        return [];
      }
    }

    return this.repository.list(db, {
      campaignId: input.campaignId,
      involvedAssetId: input.involvedAssetId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }),
    });
  }

  /** What each quest names (by quest id), as far as the reader reads it. */
  async namedOf(rows: readonly QuestWithAsset[], access: ContentAccess, db: AppDatabase = this.db): Promise<Map<string, QuestNamed>> {
    const full = access.isFullView;
    const candidates = await this.assets.findMany(
      rows.flatMap(({ quest }) => namedIds(quest, full)),
      db,
    );
    let readable: Readable = null;

    if (!full) {
      const ids = await access.readableIds("READ", [...candidates.values()]);
      readable = (asset) => ids.has(asset.id);
    }

    return new Map(rows.map(({ quest }) => [quest.id, this.toNamed(namedIds(quest, full), candidates, readable)]));
  }

  /** The full view of a quest, for the answers of writes, in the action's transaction. */
  async toFullResponse(found: QuestWithAsset, db: AppDatabase): Promise<ResponseQuestFullDto> {
    const ids = namedIds(found.quest, true);

    return toQuestFullResponse(found, this.toNamed(ids, await this.assets.findMany(ids, db), null));
  }

  /**
   * The player view of a quest, for shares and the editors' preview of them
   * (`ContentPlayerView.load`). Content is named only when every reader was given it.
   */
  async loadPlayerView(
    input: { campaignId: string; assetId: string; readerIds: readonly string[] },
    db: AppDatabase,
  ): Promise<ResponseQuestPlayerDto | null> {
    const found = (await this.repository.findByAssetIds(db, [input.assetId])).get(input.assetId);

    if (!found || found.quest.campaignId !== input.campaignId) {
      return null;
    }

    const visible = await this.visibleToAll(input.campaignId, input.readerIds, db);
    const readable = (asset: AssetRow) => asset.status === "ACTIVE" && visible.has(asset.id);
    const ids = namedIds(found.quest, false);

    return toQuestPlayerResponse(found, this.toNamed(ids, await this.assets.findMany(ids, db), readable));
  }

  /** Edit routes for asset-links, for all quests of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/quests/${id}`]));
  }

  private toNamed(ids: readonly string[], assets: ReadonlyMap<string, AssetRow>, readable: Readable): QuestNamed {
    const shownIds = new Set(
      [...new Set(ids)].filter((id) => {
        const asset = assets.get(id);
        return asset !== undefined && (readable === null || readable(asset));
      }),
    );
    const references: QuestRefDto[] = [...shownIds].map((id) => {
      const asset = assets.get(id) as AssetRow;
      return { assetId: asset.id, assetType: asset.assetType, name: asset.title };
    });

    return { references, shown: (assetId) => shownIds.has(assetId) };
  }

  /** Asset ids the visibility providers grant each of these readers. */
  private async visibleToAll(campaignId: string, readerIds: readonly string[], db: AppDatabase): Promise<Set<string>> {
    const perReader = await Promise.all(
      readerIds.map(async (actorId) => new Set(await this.assets.listVisibleAssetIds({ campaignId, actorId }, db))),
    );
    const [first, ...others] = perReader;

    return new Set([...(first ?? [])].filter((assetId) => others.every((ids) => ids.has(assetId))));
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** Asset and quest in the transaction of the action; any failure undoes both. */
  async createQuest(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateQuestDto,
  ): Promise<QuestWithAsset> {
    await this.assertNamed(scope.tx, params.campaignId, null, namedChecks(input));

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "QUEST",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "quest" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedQuest, {
      campaignId: params.campaignId,
      assetId: asset.id,
      type: input.type,
      state: "PLANNED",
      giverAssetId: input.giverAssetId ?? null,
      handInAssetId: input.handInAssetId ?? null,
      locationAssetId: input.locationAssetId ?? null,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      goals: input.goals,
      prerequisites: input.prerequisites,
      items: input.items,
      rewards: input.rewards,
      repeatable: input.repeatable,
      maxRuns: input.maxRuns ?? null,
      run: 1,
    });

    return this.requireQuest(scope.tx, created.id);
  }

  /**
   * Asset fields first, then the quest. `merged` names the fields of both that kept a newer value
   * from somebody else.
   */
  async updateQuest(
    scope: ActionScope,
    params: { found: QuestWithAsset; actorId: string; command: UpdateQuestDto },
  ): Promise<{ record: QuestWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, ...fields } = params.command;
    const { quest, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived quests cannot be modified", { assetId: asset.id });
    }

    await this.assertNamed(scope.tx, quest.campaignId, asset.id, namedChecks(fields));

    const assetPatch = Object.fromEntries(
      Object.entries(ASSET_FIELDS)
        .filter(([key]) => fields[key as keyof typeof ASSET_FIELDS] !== undefined)
        .map(([key, column]) => [column, fields[key as keyof typeof ASSET_FIELDS]]),
    );

    if (Object.keys(assetPatch).length > 0) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId: params.actorId,
        patch: assetPatch,
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(fields).filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS)),
    );

    // A quest that is no longer repeatable has no number of runs.
    if (set.repeatable === false && set.maxRuns === undefined) {
      set.maxRuns = null;
    }

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedQuest, quest.id, () => ({ set, baseVersion: expectedVersion }));

      merged.push(...result.merged);
    }

    return { record: await this.requireQuest(scope.tx, quest.id), merged };
  }

  /**
   * Moves the quest to another state (the version must match: it decides about bookings). Leaving
   * an outcome takes back what it booked in this run, reaching one books its reputation changes.
   */
  async changeState(
    scope: ActionScope,
    found: QuestWithAsset,
    command: ChangeQuestStateDto,
  ): Promise<ResponseQuestStateDto["reputation"]> {
    const { quest } = found;

    if (found.asset.status === "ARCHIVED") {
      throw new ConflictError("Archived quests cannot be modified", { assetId: found.asset.id });
    }
    if (quest.version !== command.expectedVersion) {
      throw new VersionConflictError("The quest changed meanwhile", { currentVersion: quest.version });
    }
    if (quest.state === command.state) {
      return null;
    }

    await scope.change(this.trackedQuest, quest.id, () => ({
      set: { state: command.state },
      baseVersion: command.expectedVersion,
    }));
    this.chronicleState(scope, quest, command.state, quest.run);

    return this.settleReputation(scope, quest, quest.state, command.state);
  }

  /** Moves the quest of an asset to a state whatever its version, as a scene's effect does. */
  async moveTo(scope: ActionScope, campaignId: string, questAssetId: string, state: QuestRow["state"]): Promise<void> {
    const found = (await this.repository.findByAssetIds(scope.tx, [questAssetId])).get(questAssetId);

    if (!found || found.quest.campaignId !== campaignId) {
      throw new NotFoundError("Quest not found");
    }
    await this.changeState(scope, found, { state, expectedVersion: found.quest.version });
  }

  /** The next run of a finished repeatable quest: offered again, every goal open. */
  async rerun(scope: ActionScope, found: QuestWithAsset, expectedVersion: number): Promise<void> {
    const { quest } = found;

    if (found.asset.status === "ARCHIVED") {
      throw new ConflictError("Archived quests cannot be modified", { assetId: found.asset.id });
    }
    if (quest.version !== expectedVersion) {
      throw new VersionConflictError("The quest changed meanwhile", { currentVersion: quest.version });
    }
    if (!quest.repeatable) {
      throw new ConflictError("Only repeatable quests run again", { reason: "notRepeatable" });
    }
    if (!isOutcome(quest.state)) {
      throw new ConflictError("Only a finished quest runs again", { reason: "notFinished" });
    }
    if (quest.maxRuns !== null && quest.run >= quest.maxRuns) {
      throw new ConflictError("The quest ran as often as it may", { reason: "maxRuns" });
    }

    const goals = questParts(quest).goals.map((goal) => ({ ...goal, done: false }));

    await scope.change(this.trackedQuest, quest.id, () => ({
      set: { run: quest.run + 1, state: "OFFERED", goals },
      baseVersion: expectedVersion,
    }));
    this.chronicleState(scope, quest, "OFFERED", quest.run + 1);
  }

  /**
   * Tells the chronicle about the quest's new state. Players read it while they read the quest;
   * a quest put back to planning is the game master's.
   */
  private chronicleState(scope: ActionScope, quest: QuestRow, state: string, run: number): void {
    scope.emit(
      chronicledEvent(
        CHRONICLED_EVENTS.questStateChanged,
        quest.campaignId,
        {
          kind: "QUEST",
          code: "quest.state",
          params: { state, run },
          subjectAssetId: quest.assetId,
          visibility: state === "PLANNED" ? "GM_ONLY" : "PLAYERS",
        },
        { questId: quest.id },
      ),
    );
  }

  private async settleReputation(
    scope: ActionScope,
    quest: QuestRow,
    from: string,
    to: string,
  ): Promise<ResponseQuestStateDto["reputation"]> {
    const leaving = isOutcome(from);
    const reaching = isOutcome(to);

    if (!leaving && !reaching) return null;

    const withdrawn = leaving
      ? await this.reputation.withdrawSource(scope, { sourceAssetId: quest.assetId, sourceKey: sourceKeyOf(quest.run, from) })
      : 0;
    let booked = 0;
    let missing: QuestRefDto[] = [];

    if (reaching) {
      const rewards = questParts(quest).rewards;
      const changes = rewards.reputation.flatMap((entry) => {
        const delta = to === "COMPLETED" ? entry.success : entry.failure;
        return delta === null ? [] : [{ subjectAssetId: entry.subjectAssetId, delta }];
      });
      const result = changes.length
        ? await this.reputation.applySource(scope, {
            campaignId: quest.campaignId,
            source: "QUEST",
            sourceAssetId: quest.assetId,
            sourceKey: sourceKeyOf(quest.run, to),
            changes,
          })
        : null;

      if (result === null && withdrawn === 0) return null;
      booked = result?.booked ?? 0;
      const missingAssets = await this.assets.findMany(result?.missing ?? [], scope.tx);
      missing = [...missingAssets.values()].map((asset) => ({ assetId: asset.id, assetType: asset.assetType, name: asset.title }));
    }

    return withdrawn === 0 && booked === 0 && missing.length === 0 ? null : { booked, withdrawn, missing };
  }

  /**
   * Giver, hand-in, place, prerequisites and the subjects of reputation rewards must name content of
   * the right kind in this campaign. Giver, hand-in and place
   * must be active; prerequisites and rewards are only shown or booked later, so archived ones pass.
   */
  private async assertNamed(db: AppDatabase, campaignId: string, ownAssetId: string | null, checks: NamedCheck[]): Promise<void> {
    if (checks.length === 0) return;

    const found = await this.assets.findMany(
      checks.map((check) => check.assetId),
      db,
    );
    const issues = checks.flatMap((check) => {
      const asset = found.get(check.assetId);
      const ownCampaign = asset && asset.campaignId === campaignId;

      if (!asset || !ownCampaign || !check.types.includes(asset.assetType) || asset.id === ownAssetId) {
        return [{ path: check.path, code: "REFERENCE_MISSING", message: "The content doesn't exist" }];
      }
      if (check.active && asset.status === "ARCHIVED") {
        return [{ path: check.path, code: "REFERENCE_ARCHIVED", message: "The content is archived" }];
      }
      return [];
    });

    if (issues.length > 0) {
      throw new ConflictError("The quest names content it can't name", { issues });
    }
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /**
   * What a quest refers to: its items (`QUEST_ITEM`) and the items of its rewards (`REWARD`), so they
   * stay in use and can't be archived meanwhile.
   */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    return found ? itemReferences(found.quest) : [];
  }

  /**
   * The check of a quest at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its items are items the campaign may use.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);
    const references = found ? itemReferences(found.quest) : [];

    if (references.length === 0) {
      return;
    }

    const { missing, issues } = await this.assets.collectReferenceIssues(
      db,
      {
        assetId: asset.id,
        campaignId: asset.campaignId,
      },
      references.map((reference) => ({ assetId: reference.assetId, path: [...reference.path], assetTypes: ["ITEM"] })),
    );

    if (missing.length > 0) {
      throw new NotFoundError("Item not found");
    }

    if (issues.length > 0) {
      throw new ConflictError("The item can't be used", { issues });
    }
  }
}

/** The reputation booked for one outcome of one run. */
function sourceKeyOf(run: number, outcome: string): string {
  return `${run}:${outcome}`;
}

/** Ids of everything a quest names; the player view only names what it shows. */
function namedIds(quest: QuestRow, full: boolean): string[] {
  const { prerequisites, items, rewards } = questParts(quest);
  const parties = [quest.giverAssetId, quest.handInAssetId, quest.locationAssetId].flatMap((id) => (id ? [id] : []));
  const shown = [...parties, ...items.map((item) => item.itemAssetId), ...rewards.items.map((item) => item.itemAssetId)];

  if (!full) return shown;

  return [...shown, ...prerequisites.flatMap(prerequisiteAssetId), ...rewards.reputation.map((entry) => entry.subjectAssetId)];
}

function prerequisiteAssetId(entry: QuestPrerequisiteDto): string[] {
  switch (entry.kind) {
    case "QUEST":
      return [entry.questAssetId];
    case "ITEM":
      return [entry.itemAssetId];
    case "REPUTATION":
      return [entry.subjectAssetId];
    default:
      return [];
  }
}

/** The named content of a create or update command that must exist (only fields it sends). */
function namedChecks(input: {
  giverAssetId?: string | null | undefined;
  handInAssetId?: string | null | undefined;
  locationAssetId?: string | null | undefined;
  prerequisites?: QuestPrerequisiteDto[] | undefined;
  rewards?: QuestRewardsDto | undefined;
}): NamedCheck[] {
  const checks: NamedCheck[] = [];

  if (input.giverAssetId) checks.push({ assetId: input.giverAssetId, path: ["giverAssetId"], types: PARTIES, active: true });
  if (input.handInAssetId) checks.push({ assetId: input.handInAssetId, path: ["handInAssetId"], types: PARTIES, active: true });
  if (input.locationAssetId) {
    checks.push({ assetId: input.locationAssetId, path: ["locationAssetId"], types: ["LOCATION"], active: true });
  }
  (input.prerequisites ?? []).forEach((entry, index) => {
    const path = ["prerequisites", index];
    if (entry.kind === "QUEST") checks.push({ assetId: entry.questAssetId, path: [...path, "questAssetId"], types: ["QUEST"] });
    if (entry.kind === "ITEM") checks.push({ assetId: entry.itemAssetId, path: [...path, "itemAssetId"], types: ["ITEM"] });
    if (entry.kind === "REPUTATION") {
      checks.push({ assetId: entry.subjectAssetId, path: [...path, "subjectAssetId"], types: REPUTATION_SUBJECTS });
    }
  });
  (input.rewards?.reputation ?? []).forEach((entry, index) => {
    checks.push({
      assetId: entry.subjectAssetId,
      path: ["rewards", "reputation", index, "subjectAssetId"],
      types: REPUTATION_SUBJECTS,
    });
  });

  return checks;
}

function itemReferences(quest: QuestRow): ContentReference[] {
  const { items, rewards } = questParts(quest);

  return [
    ...items.map((item, index) => ({
      assetId: item.itemAssetId,
      path: ["items", String(index), "itemAssetId"],
      kind: "QUEST_ITEM",
    })),
    ...rewards.items.map((item, index) => ({
      assetId: item.itemAssetId,
      path: ["rewards", "items", String(index), "itemAssetId"],
      kind: "REWARD",
    })),
  ];
}
