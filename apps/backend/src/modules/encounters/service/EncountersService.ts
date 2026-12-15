import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import type { ActionScope } from "#core/history/types";
import type { RulesetEditionPort } from "#core/ruleset/rulesetEditions";
import { difficultyMethodOf, type EncounterDifficultyMethod, rateEncounter } from "#core/rules/encounterDifficulty";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentReference,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { AudioModuleDependencies } from "#src/modules/audio/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import type { EncounterRewardsDto } from "#src/modules/encounters/domain/dto/BaseEncounterDto";
import type { CreateEncounterDto } from "#src/modules/encounters/domain/dto/CreateEncounterDto";
import {
  type EncounterFigures,
  type EncounterNamed,
  encounterParts,
  type EncounterRefDto,
  type ResponseEncounterFullDto,
  type ResponseEncounterPlayerDto,
  type ResponseEncounterStateDto,
  toDifficulty,
  toEncounterFullResponse,
  toEncounterPlayerResponse,
} from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import type { ChangeEncounterStateDto, UpdateEncounterDto } from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import { ENCOUNTER_BOOKING_OUTCOMES } from "#src/modules/encounters/domain/entities/EncountersTable";
import type {
  EncounterRow,
  EncountersRepository,
  EncounterWithAsset,
} from "#src/modules/encounters/domain/repository/EncountersRepository";
import { createTrackedEncounter, type TrackedEncounter } from "#src/modules/encounters/history/TrackedEncounter";
import type { MonstersModuleDependencies } from "#src/modules/monsters/index";
import type { ReputationModuleDependencies } from "#src/modules/reputation/index";

const NOT_FOUND = "Encounter not found";

/** Fields of the asset that encounters show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/** Which content a reader may see named; `null` for the full view, where everything is named. */
type Readable = ((asset: AssetRow) => boolean) | null;

type BookingOutcome = (typeof ENCOUNTER_BOOKING_OUTCOMES)[number];

const isBookingOutcome = (outcome: string | null): outcome is BookingOutcome =>
  outcome !== null && (ENCOUNTER_BOOKING_OUTCOMES as readonly string[]).includes(outcome);

/** Content the group can have a reputation with. */
const REPUTATION_SUBJECTS = ["FACTION", "NPC", "LOCATION"];

/** The types of encounters for the shared write use cases (`CreateContentUseCase` …). */
export type EncounterContent = {
  path: { campaignId: string; encounterId: string };
  found: EncounterWithAsset;
  record: EncounterWithAsset;
  create: CreateEncounterDto;
  update: UpdateEncounterDto;
};

/** Content an encounter names that must exist when it is written. */
type NamedCheck = { assetId: string; path: (string | number)[]; types: readonly string[]; active?: boolean };

/**
 * The encounters of a campaign, each an asset of type `ENCOUNTER` (`STORY` content: players learn of
 * an encounter through a content share and see its frame). The asset holds name, summary and status,
 * the encounter row its kind, the game's state with the outcome, place, trigger, phases, challenges,
 * monsters, persons, reward and the battle map's grid. Its difficulty is computed on reading from the
 * monsters' experience and the group (its own or the campaign's). Resolving it with a victory or
 * defeat books the reputation named for it, leaving that takes it back.
 */
export class EncountersService {
  public readonly trackedEncounter: TrackedEncounter;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<EncounterContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: EncountersRepository,
    public readonly assets: PublicService<AssetsService>,
    private readonly reputation: ReputationModuleDependencies["service"],
    private readonly monsters: MonstersModuleDependencies["service"],
    private readonly settings: CampaignSettingsModuleDependencies["service"],
    private readonly rulesetEditions: RulesetEditionPort,
    private readonly campaignAccess: CampaignAccessPort,
    private readonly audio: AudioModuleDependencies["service"],
  ) {
    this.trackedEncounter = createTrackedEncounter({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived encounters cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<EncounterContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignEncounter(db, path),
      create: (scope, owner, command) => this.createEncounter(scope, owner, command),
      update: (scope, change) => this.updateEncounter(scope, change),
      reload: (db, found) => this.requireEncounter(db, found.encounter.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireEncounter(db: AppDatabase, encounterId: string): Promise<EncounterWithAsset> {
    const found = await this.repository.findById(db, encounterId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** An encounter of the campaign; those of other campaigns are 404. */
  async requireCampaignEncounter(
    db: AppDatabase,
    path: { campaignId: string; encounterId: string },
  ): Promise<EncounterWithAsset> {
    const found = await this.requireEncounter(db, path.encounterId);

    if (found.encounter.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** An encounter of the campaign the viewer reads: all for the full view, shared active ones for players. */
  async requireReadableEncounter(
    access: ContentAccess,
    path: { campaignId: string; encounterId: string },
    db: AppDatabase = this.db,
  ): Promise<EncounterWithAsset> {
    const found = await this.requireCampaignEncounter(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND, db);

    return found;
  }

  /** The encounters the viewer reads (`archived`: the archived ones instead), by name. */
  async list(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; assetId?: string | undefined; involvedAssetId?: string | undefined },
    db: AppDatabase = this.db,
  ): Promise<EncounterWithAsset[]> {
    // A player learns nothing about content they don't read through the filter, and never which
    // encounters a monster is in (monsters are opponents, never shown to players).
    if (input.involvedAssetId && !access.isFullView) {
      const involved = await this.assets.findMany([input.involvedAssetId], db);
      const asset = involved.get(input.involvedAssetId);
      const readable = await access.readableIds("READ", [...involved.values()], db);

      if (!asset || asset.assetType === "MONSTER" || !readable.has(input.involvedAssetId)) {
        return [];
      }
    }

    return this.repository.list(db, {
      campaignId: input.campaignId,
      involvedAssetId: input.involvedAssetId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });
  }

  /** What each encounter names (by encounter id), as far as the reader reads it. */
  async namedOf(
    rows: readonly EncounterWithAsset[],
    access: ContentAccess,
    db: AppDatabase = this.db,
  ): Promise<Map<string, EncounterNamed>> {
    const full = access.isFullView;
    const candidates = await this.assets.findMany(
      rows.flatMap(({ encounter }) => namedIds(encounter, full)),
      db,
    );
    let readable: Readable = null;

    if (!full) {
      const ids = await access.readableIds("READ", [...candidates.values()], db);
      readable = (asset) => ids.has(asset.id);
    }

    return new Map(rows.map(({ encounter }) => [encounter.id, this.toNamed(namedIds(encounter, full), candidates, readable)]));
  }

  /**
   * Difficulty and reward experience of each encounter (by encounter id), for the full view: the
   * campaign's group and edition are read once per campaign, the monsters' experience in one query.
   */
  async figuresOf(rows: readonly EncounterWithAsset[], db: AppDatabase = this.db): Promise<Map<string, EncounterFigures>> {
    const campaignIds = [...new Set(rows.map(({ encounter }) => encounter.campaignId))];
    const campaigns = new Map(
      await Promise.all(campaignIds.map(async (campaignId) => [campaignId, await this.campaignFacts(campaignId, db)] as const)),
    );
    const experience = await this.monsters.experienceOf(
      [...new Set(rows.flatMap(({ encounter }) => encounterParts(encounter).monsters.map((entry) => entry.monsterAssetId)))],
      db,
    );

    return new Map(
      rows.map(({ encounter }) => {
        const facts = campaigns.get(encounter.campaignId) as { method: EncounterDifficultyMethod; party: { size: number; level: number } };
        const { monsters, rewards } = encounterParts(encounter);
        const party =
          encounter.partySize !== null && encounter.partyLevel !== null
            ? { size: encounter.partySize, level: encounter.partyLevel, source: "ENCOUNTER" as const }
            : { ...facts.party, source: "CAMPAIGN" as const };
        // Monsters that are gone count nothing.
        const result = rateEncounter(
          facts.method,
          party,
          monsters.map((entry) => ({ experience: experience.get(entry.monsterAssetId) ?? 0, count: entry.count })),
        );

        return [
          encounter.id,
          {
            difficulty: toDifficulty(result, party, encounter.difficultyOverride),
            rewardExperience: rewardExperienceOf(rewards, result.experience),
          },
        ];
      }),
    );
  }

  /** The full view of an encounter, for the answers of writes, in the action's transaction. */
  async toFullResponse(found: EncounterWithAsset, db: AppDatabase): Promise<ResponseEncounterFullDto> {
    const ids = namedIds(found.encounter, true);
    const figures = (await this.figuresOf([found], db)).get(found.encounter.id) as EncounterFigures;

    return toEncounterFullResponse(found, this.toNamed(ids, await this.assets.findMany(ids, db), null), figures);
  }

  /**
   * The player view of an encounter, for shares and the editors' preview of them
   * (`ContentPlayerView.load`). Content is named only when every reader was given it.
   */
  async loadPlayerView(
    input: { campaignId: string; assetId: string; readerIds: readonly string[] },
    db: AppDatabase,
  ): Promise<ResponseEncounterPlayerDto | null> {
    const found = (await this.repository.findByAssetIds(db, [input.assetId])).get(input.assetId);

    if (!found || found.encounter.campaignId !== input.campaignId) {
      return null;
    }

    const visible = await this.visibleToAll(input.campaignId, input.readerIds, db);
    const readable = (asset: AssetRow) => asset.status === "ACTIVE" && (asset.campaignId === null || visible.has(asset.id));
    const ids = namedIds(found.encounter, false);

    return toEncounterPlayerResponse(found, this.toNamed(ids, await this.assets.findMany(ids, db), readable));
  }

  /** Edit routes for asset-links, for all encounters of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/encounters/${id}`]));
  }

  private async campaignFacts(
    campaignId: string,
    db: AppDatabase,
  ): Promise<{ method: EncounterDifficultyMethod; party: { size: number; level: number } }> {
    const rulesetId = await this.campaignAccess.findRulesetId(campaignId, db);
    const editionYear = rulesetId ? ((await this.rulesetEditions.listEditionYears([rulesetId], db)).get(rulesetId) ?? null) : null;

    return { method: difficultyMethodOf(editionYear), party: await this.settings.party(campaignId, db) };
  }

  private toNamed(ids: readonly string[], assets: ReadonlyMap<string, AssetRow>, readable: Readable): EncounterNamed {
    const shownIds = new Set(
      [...new Set(ids)].filter((id) => {
        const asset = assets.get(id);
        return asset !== undefined && (readable === null || readable(asset));
      }),
    );
    const references: EncounterRefDto[] = [...shownIds].map((id) => {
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

  /** Asset and encounter in the transaction of the action; any failure undoes both. */
  async createEncounter(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateEncounterDto,
    /** A copy's source: what it names stays named, archived since or not. */
    copyOf?: EncounterRow,
  ): Promise<EncounterWithAsset> {
    await this.assertNamed(scope.tx, params.campaignId, namedAnew(input, copyOf));
    await this.audio.assertMusicFields(scope.tx, params.campaignId, {
      playlist: { next: input.playlistAssetId, stored: copyOf?.playlistAssetId, path: "playlistAssetId" },
      sounds: { next: input.soundAssetIds, stored: copyOf?.soundAssetIds, path: "soundAssetIds" },
    });

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "ENCOUNTER",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "encounter" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedEncounter, {
      campaignId: params.campaignId,
      assetId: asset.id,
      type: input.type,
      state: "PLANNED",
      outcome: null,
      locationAssetId: input.locationAssetId ?? null,
      opposingAlignment: input.opposingAlignment ?? null,
      triggerTiming: input.triggerTiming ?? null,
      triggerText: input.triggerText ?? null,
      playlistAssetId: input.playlistAssetId,
      soundAssetIds: input.soundAssetIds,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      difficultyOverride: input.difficultyOverride ?? null,
      partySize: input.partySize ?? null,
      partyLevel: input.partyLevel ?? null,
      phases: input.phases,
      challenges: input.challenges,
      monsters: input.monsters,
      npcs: input.npcs,
      rewards: input.rewards,
      battlemap: input.battlemap ?? null,
    });

    return this.requireEncounter(scope.tx, created.id);
  }

  /** A copy of the encounter, planned again: same content, no share, tags or links (pictures: the use case). */
  async duplicateEncounter(
    scope: ActionScope,
    params: { actorId: string; source: EncounterWithAsset; name: string | undefined },
  ): Promise<EncounterWithAsset> {
    const { encounter, asset } = params.source;

    return this.createEncounter(
      scope,
      { actorId: params.actorId, campaignId: encounter.campaignId },
      {
        name: params.name ?? asset.title,
        summary: asset.summary,
        status: asset.status === "DRAFT" ? "DRAFT" : "ACTIVE",
        type: encounter.type,
        locationAssetId: encounter.locationAssetId,
        opposingAlignment: encounter.opposingAlignment,
        triggerTiming: encounter.triggerTiming,
        triggerText: encounter.triggerText,
        playlistAssetId: encounter.playlistAssetId,
        soundAssetIds: encounter.soundAssetIds,
        description: encounter.description,
        gmNotes: encounter.gmNotes,
        difficultyOverride: encounter.difficultyOverride,
        partySize: encounter.partySize,
        partyLevel: encounter.partyLevel,
        ...encounterParts(encounter),
      },
      encounter,
    );
  }

  /**
   * Asset fields first, then the encounter. `merged` names the fields of both that kept a newer value
   * from somebody else.
   */
  async updateEncounter(
    scope: ActionScope,
    params: { found: EncounterWithAsset; actorId: string; command: UpdateEncounterDto },
  ): Promise<{ record: EncounterWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, ...fields } = params.command;
    const { encounter, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived encounters cannot be modified", { assetId: asset.id });
    }

    await this.assertNamed(scope.tx, encounter.campaignId, namedAnew(fields, encounter));
    await this.audio.assertMusicFields(scope.tx, encounter.campaignId, {
      playlist: { next: fields.playlistAssetId, stored: encounter.playlistAssetId, path: "playlistAssetId" },
      sounds: { next: fields.soundAssetIds, stored: encounter.soundAssetIds, path: "soundAssetIds" },
    });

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

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedEncounter, encounter.id, () => ({ set, baseVersion: expectedVersion }));

      merged.push(...result.merged);
    }

    return { record: await this.requireEncounter(scope.tx, encounter.id), merged };
  }

  /**
   * Moves the encounter to another state (the version must match: it decides about bookings).
   * Leaving a victory or defeat takes back what it booked, reaching one books its reputation changes.
   */
  async changeState(
    scope: ActionScope,
    found: EncounterWithAsset,
    command: ChangeEncounterStateDto,
  ): Promise<ResponseEncounterStateDto["reputation"]> {
    const { encounter } = found;
    const outcome = command.outcome ?? null;

    if (found.asset.status === "ARCHIVED") {
      throw new ConflictError("Archived encounters cannot be modified", { assetId: found.asset.id });
    }
    if (encounter.version !== command.expectedVersion) {
      throw new VersionConflictError("The encounter changed meanwhile", { currentVersion: encounter.version });
    }
    if (encounter.state === command.state && encounter.outcome === outcome) {
      return null;
    }

    await scope.change(this.trackedEncounter, encounter.id, () => ({
      set: { state: command.state, outcome },
      baseVersion: command.expectedVersion,
    }));
    // The chronicle: players read it while they read the encounter; planning stays the game master's.
    scope.emit(
      chronicledEvent(
        CHRONICLED_EVENTS.encounterStateChanged,
        encounter.campaignId,
        {
          kind: encounter.type === "COMBAT" ? "COMBAT" : "STORY",
          code: "encounter.state",
          params: { state: command.state, outcome },
          subjectAssetId: encounter.assetId,
          visibility: command.state === "PLANNED" || command.state === "DISCARDED" ? "GM_ONLY" : "PLAYERS",
        },
        { encounterId: encounter.id },
      ),
    );

    return this.settleReputation(scope, encounter, encounter.outcome, outcome);
  }

  private async settleReputation(
    scope: ActionScope,
    encounter: EncounterRow,
    from: string | null,
    to: string | null,
  ): Promise<ResponseEncounterStateDto["reputation"]> {
    const leaving = isBookingOutcome(from) && from !== to;
    const reaching = isBookingOutcome(to) && from !== to;

    if (!leaving && !reaching) return null;

    const withdrawn = leaving
      ? await this.reputation.withdrawSource(scope, { sourceAssetId: encounter.assetId, sourceKey: from as string })
      : 0;
    let booked = 0;
    let missing: EncounterRefDto[] = [];

    if (reaching) {
      const changes = encounterParts(encounter).rewards.reputation.flatMap((entry) => {
        const delta = to === "VICTORY" ? entry.victory : entry.defeat;
        return delta === null ? [] : [{ subjectAssetId: entry.subjectAssetId, delta }];
      });
      const result = changes.length
        ? await this.reputation.applySource(scope, {
            campaignId: encounter.campaignId,
            source: "ENCOUNTER",
            sourceAssetId: encounter.assetId,
            sourceKey: to as string,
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
   * Place, persons and monsters must be active content of the right kind in this campaign; subjects
   * of reputation rewards only exist (they are booked later, an archived one gets nothing then).
   */
  private async assertNamed(db: AppDatabase, campaignId: string, checks: NamedCheck[]): Promise<void> {
    if (checks.length === 0) return;

    const found = await this.assets.findMany(
      checks.map((check) => check.assetId),
      db,
    );
    const issues = checks.flatMap((check) => {
      const asset = found.get(check.assetId);

      if (!asset || asset.campaignId !== campaignId || !check.types.includes(asset.assetType)) {
        return [{ path: check.path, code: "REFERENCE_MISSING", message: "The content doesn't exist" }];
      }
      if (check.active && asset.status === "ARCHIVED") {
        return [{ path: check.path, code: "REFERENCE_ARCHIVED", message: "The content is archived" }];
      }
      return [];
    });

    if (issues.length > 0) {
      throw new ConflictError("The encounter names content it can't name", { issues });
    }
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /**
   * What an encounter refers to: its monsters (`OPPONENT`) and the items of its reward (`REWARD`),
   * so they stay in use and can't be archived meanwhile.
   */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    return found ? contentReferences(found.encounter) : [];
  }

  /**
   * The check of an encounter at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its monsters are active monsters of the campaign (also when it is
   * restored), the items of its reward items the campaign may use.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) return;

    const { monsters, rewards } = encounterParts(found.encounter);

    await this.assertNamed(
      db,
      found.encounter.campaignId,
      monsters.map((entry, index) => ({
        assetId: entry.monsterAssetId,
        path: ["monsters", index, "monsterAssetId"],
        types: ["MONSTER"],
        active: true,
      })),
    );

    if (rewards.items.length === 0) return;

    const { missing, issues } = await this.assets.collectReferenceIssues(
      db,
      {
        assetId: asset.id,
        campaignId: asset.campaignId,
        campaignRulesetId: asset.campaignId ? await this.campaignAccess.findRulesetId(asset.campaignId, db) : null,
      },
      rewards.items.map((item, index) => ({
        assetId: item.itemAssetId,
        path: ["rewards", "items", String(index), "itemAssetId"],
        assetTypes: ["ITEM"],
      })),
    );

    if (missing.length > 0) {
      throw new NotFoundError("Item not found");
    }

    if (issues.length > 0) {
      throw new ConflictError("The item can't be used", { issues });
    }
  }
}

/** The experience the reward yields: the monsters' (as computed) or the given one. */
function rewardExperienceOf(rewards: EncounterRewardsDto, monsterExperience: number): number | null {
  if (rewards.experienceFromMonsters) {
    return monsterExperience > 0 ? monsterExperience : null;
  }

  return rewards.experience;
}

/** Ids of everything an encounter names; the player view only names its place and persons. */
function namedIds(encounter: EncounterRow, full: boolean): string[] {
  const { npcs, monsters, rewards } = encounterParts(encounter);
  const shown = [encounter.locationAssetId, ...npcs.map((entry) => entry.npcAssetId)].flatMap((id) => (id ? [id] : []));

  if (!full) return shown;

  return [
    ...shown,
    ...monsters.map((entry) => entry.monsterAssetId),
    ...rewards.items.map((entry) => entry.itemAssetId),
    ...rewards.reputation.map((entry) => entry.subjectAssetId),
  ];
}

/**
 * What a command names anew: content the stored encounter (or a copy's source) names already stays
 * named, archived since or not (places, persons, reputation subjects are no references). Monsters
 * are checked again by the content verification anyway.
 */
function namedAnew(input: Parameters<typeof namedChecks>[0], stored: EncounterRow | undefined): NamedCheck[] {
  const sent = namedChecks(input);

  if (!stored) return sent;

  const before = new Set(
    namedChecks({ locationAssetId: stored.locationAssetId, ...encounterParts(stored) }).map((check) => `${check.types.join("|")}:${check.assetId}`),
  );

  return sent.filter((check) => !before.has(`${check.types.join("|")}:${check.assetId}`));
}

/** The named content of a create or update command that must exist (only fields it sends). */
function namedChecks(input: {
  locationAssetId?: string | null | undefined;
  npcs?: { npcAssetId: string }[] | undefined;
  monsters?: { monsterAssetId: string }[] | undefined;
  rewards?: EncounterRewardsDto | undefined;
}): NamedCheck[] {
  const checks: NamedCheck[] = [];

  if (input.locationAssetId) {
    checks.push({ assetId: input.locationAssetId, path: ["locationAssetId"], types: ["LOCATION"], active: true });
  }
  (input.npcs ?? []).forEach((entry, index) => {
    checks.push({ assetId: entry.npcAssetId, path: ["npcs", index, "npcAssetId"], types: ["NPC"], active: true });
  });
  (input.monsters ?? []).forEach((entry, index) => {
    checks.push({ assetId: entry.monsterAssetId, path: ["monsters", index, "monsterAssetId"], types: ["MONSTER"], active: true });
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

function contentReferences(encounter: EncounterRow): ContentReference[] {
  const { monsters, rewards } = encounterParts(encounter);

  return [
    ...monsters.map((entry, index) => ({
      assetId: entry.monsterAssetId,
      path: ["monsters", String(index), "monsterAssetId"],
      kind: "OPPONENT",
    })),
    ...rewards.items.map((item, index) => ({
      assetId: item.itemAssetId,
      path: ["rewards", "items", String(index), "itemAssetId"],
      kind: "REWARD",
    })),
  ];
}
