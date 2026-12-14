import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import type { ActionScope } from "#core/history/types";
import type { ActorRow, ActorsService, ResponseStatBlockDto } from "#src/modules/actors/index";
import type { AssetLinksService } from "#src/modules/asset-links/index";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentReference,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { CreateNpcDto } from "#src/modules/npcs/domain/dto/CreateNpcDto";
import {
  type NpcNamed,
  type NpcRefDto,
  type NpcRelationshipDto,
  type ResponseNpcFullDto,
  type ResponseNpcPlayerDto,
  toNpcFullResponse,
  toNpcPlayerResponse,
} from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import type { UpdateNpcDto } from "#src/modules/npcs/domain/dto/UpdateNpcDto";
import { NPC_RELATIONSHIP_KINDS } from "#src/modules/npcs/domain/entities/NpcsTable";
import type { NpcRow, NpcsRepository, NpcWithAsset } from "#src/modules/npcs/domain/repository/NpcsRepository";
import { createTrackedNpc, type TrackedNpc } from "#src/modules/npcs/history/TrackedNpc";
import { NPC_RELATIONSHIP } from "#src/modules/npcs/service/npcRelationship";

const NOT_FOUND = "Person not found";

/** Fields of the asset that persons show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };
const ROW_FIELD_NAMES: Record<string, string> = { secretRevealedAt: "secretRevealed" };

/** The proficiency bonus of a person's level (`ceil(level / 4) + 1`, level 1 without one). */
function proficiencyBonusOf(level: number | null): number {
  return Math.ceil((level ?? 1) / 4) + 1;
}

/** Which content a reader may see named; `null` for the full view, where everything is named. */
type Readable = ((asset: AssetRow) => boolean) | null;

/** The types of persons for the shared write use cases (`CreateContentUseCase` …). */
export type NpcContent = {
  path: { campaignId: string; npcId: string };
  found: NpcWithAsset;
  record: NpcWithAsset;
  create: CreateNpcDto;
  update: UpdateNpcDto;
};

/**
 * The persons of a campaign, each an asset of type `NPC` (`STORY` content: players learn of a
 * person through a content share). The asset holds name, summary and status, the person row its
 * role, attitude, species, whereabouts and texts. Relationships between persons are links of the
 * relation `NPC_RELATIONSHIP`. A person may have a stat block (an actor of its asset), only for
 * GMs and editors.
 */
export class NpcsService {
  public readonly trackedNpc: TrackedNpc;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<NpcContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: NpcsRepository,
    public readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
    private readonly campaignAccess: CampaignAccessPort,
    private readonly actors: PublicService<ActorsService>,
  ) {
    this.trackedNpc = createTrackedNpc({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived persons cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<NpcContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignNpc(db, path),
      create: (scope, owner, command) => this.createNpc(scope, owner, command),
      update: (scope, change) => this.updateNpc(scope, change),
      reload: (db, found) => this.requireNpc(db, found.npc.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireNpc(db: AppDatabase, npcId: string): Promise<NpcWithAsset> {
    const found = await this.repository.findById(db, npcId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A person of the campaign; those of other campaigns are 404. */
  async requireCampaignNpc(db: AppDatabase, path: { campaignId: string; npcId: string }): Promise<NpcWithAsset> {
    const found = await this.requireNpc(db, path.npcId);

    if (found.npc.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A person of the campaign the viewer reads: all for the full view, shared active ones for players. */
  async requireReadableNpc(
    access: ContentAccess,
    path: { campaignId: string; npcId: string },
    db: AppDatabase = this.db,
  ): Promise<NpcWithAsset> {
    const found = await this.requireCampaignNpc(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND, db);

    return found;
  }

  /** The persons the viewer reads (`archived`: the archived ones instead), by name. */
  async list(
    access: ContentAccess,
    input: {
      campaignId: string;
      archived?: boolean | undefined;
      assetId?: string | undefined;
      locationAssetId?: string | undefined;
    },
    db: AppDatabase = this.db,
  ): Promise<NpcWithAsset[]> {
    // Filtering by a place the reader doesn't read would tell who stays there: nobody, for them.
    if (input.locationAssetId && !access.isFullView) {
      const [place] = (await this.assets.findMany([input.locationAssetId], db)).values();

      if (!place || !(await access.allows("READ", place, db))) return [];
    }

    return this.repository.list(db, {
      campaignId: input.campaignId,
      assetId: input.assetId,
      locationAssetId: input.locationAssetId,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });
  }

  /** Species and place of each person (by person id), named only where the reader reads them. */
  async namedOf(
    rows: readonly NpcWithAsset[],
    access: ContentAccess,
    db: AppDatabase = this.db,
  ): Promise<Map<string, NpcNamed>> {
    const named = await this.assets.findMany(
      rows.flatMap(({ npc }) => [npc.speciesAssetId, npc.locationAssetId].filter((id) => id !== null)),
      db,
    );

    return this.toNamed(rows, named, await this.readableOf(access, [...named.values()], db));
  }

  /** The stat blocks of these persons, by asset id (persons without one are missing). */
  async statBlocksOf(rows: readonly NpcWithAsset[], db: AppDatabase = this.db): Promise<Map<string, ActorRow>> {
    return rows.length === 0 ? new Map() : this.actors.findByAssetIds(db, rows.map(({ asset }) => asset.id));
  }

  /** The person's stat block as answers carry it, with the proficiency bonus of its level; null without one. */
  async statBlockOf(found: NpcWithAsset, db: AppDatabase = this.db): Promise<ResponseStatBlockDto | null> {
    const actor = (await this.statBlocksOf([found], db)).get(found.asset.id);

    return actor ? this.actors.toResponse(actor, { proficiencyBonus: proficiencyBonusOf(found.npc.level) }) : null;
  }

  /** The person's relationships the reader may see. */
  async relationshipsOf(found: NpcWithAsset, access: ContentAccess, db: AppDatabase = this.db): Promise<NpcRelationshipDto[]> {
    const links = await this.relationshipLinks(found, db);

    return this.toRelationships(found, links, await this.readableOf(access, links.map(({ other }) => other), db));
  }

  /**
   * The full view of a person, for the answers of writes (only GMs, editors and administrators
   * write): everything is named, in the action's transaction.
   */
  async toFullResponse(found: NpcWithAsset, db: AppDatabase): Promise<ResponseNpcFullDto> {
    const named = await this.assets.findMany(
      [found.npc.speciesAssetId, found.npc.locationAssetId].filter((id) => id !== null),
      db,
    );
    const links = await this.relationshipLinks(found, db);

    return toNpcFullResponse(
      found,
      this.toNamed([found], named, null).get(found.npc.id) as NpcNamed,
      this.toRelationships(found, links, null),
      await this.statBlockOf(found, db),
    );
  }

  /**
   * The player view of a person, for shares and the editors' preview of them
   * (`ContentPlayerView.load`). Places and other persons are named only when every reader was
   * given them (shared with them, or released otherwise); global species when active.
   */
  async loadPlayerView(
    input: { campaignId: string; assetId: string; readerIds: readonly string[] },
    db: AppDatabase,
  ): Promise<ResponseNpcPlayerDto | null> {
    const found = (await this.repository.findByAssetIds(db, [input.assetId])).get(input.assetId);

    if (!found || found.npc.campaignId !== input.campaignId) {
      return null;
    }

    const visible = await this.visibleToAll(input.campaignId, input.readerIds, db);
    const readable = (asset: AssetRow) =>
      asset.status === "ACTIVE" && (asset.campaignId === null || visible.has(asset.id));
    const named = await this.assets.findMany(
      [found.npc.speciesAssetId, found.npc.locationAssetId].filter((id) => id !== null),
      db,
    );
    const links = await this.relationshipLinks(found, db);

    return toNpcPlayerResponse(
      found,
      this.toNamed([found], named, readable).get(found.npc.id) as NpcNamed,
      this.toRelationships(found, links, readable),
    );
  }

  /** Edit routes for asset-links, for all persons of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/npcs/${id}`]));
  }

  private async readableOf(access: ContentAccess, candidates: readonly AssetRow[], db: AppDatabase): Promise<Readable> {
    if (access.isFullView) {
      return null;
    }

    const readable = await access.readableIds("READ", candidates, db);

    return (asset) => readable.has(asset.id);
  }

  private toNamed(
    rows: readonly NpcWithAsset[],
    named: ReadonlyMap<string, AssetRow>,
    readable: Readable,
  ): Map<string, NpcNamed> {
    const refOf = (assetId: string | null): NpcRefDto | null => {
      const asset = assetId ? named.get(assetId) : undefined;

      return asset && (readable === null || readable(asset)) ? { assetId: asset.id, name: asset.title } : null;
    };

    return new Map(
      rows.map(({ npc }) => [npc.id, { species: refOf(npc.speciesAssetId), location: refOf(npc.locationAssetId) }]),
    );
  }

  private async relationshipLinks(found: NpcWithAsset, db: AppDatabase) {
    return this.links.linksOfRelation(
      { campaignId: found.npc.campaignId, assetId: found.asset.id, relationType: NPC_RELATIONSHIP.type },
      db,
    );
  }

  private toRelationships(
    found: NpcWithAsset,
    links: Awaited<ReturnType<NpcsService["relationshipLinks"]>>,
    readable: Readable,
  ): NpcRelationshipDto[] {
    return links.flatMap(({ link, other }) => {
      const kind = NPC_RELATIONSHIP_KINDS.find((item) => item === (link.metadata as { kind?: unknown }).kind);

      if (!kind || (readable !== null && !readable(other))) {
        return [];
      }

      return [
        {
          linkId: link.id,
          direction: link.sourceAssetId === found.asset.id ? "OUT" : "IN",
          kind,
          person: { assetId: other.id, name: other.title },
        },
      ];
    });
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

  /** Asset and person in the transaction of the action; any failure undoes both. */
  async createNpc(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateNpcDto,
  ): Promise<NpcWithAsset> {
    await this.assertLocation(scope.tx, params.campaignId, input.locationAssetId ?? null);

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "NPC",
        title: input.name,
        // Names may repeat (two guards called "Hauptmann").
        slug: slugify(input.name, { unique: true, fallback: "person" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedNpc, {
      campaignId: params.campaignId,
      assetId: asset.id,
      role: input.role,
      roleLabel: input.roleLabel ?? null,
      attitude: input.attitude,
      lifeStatus: input.lifeStatus,
      speciesAssetId: input.speciesAssetId ?? null,
      speciesText: input.speciesText ?? null,
      locationAssetId: input.locationAssetId ?? null,
      epithet: input.epithet ?? null,
      appearance: input.appearance ?? null,
      voice: input.voice ?? null,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      secret: input.secret ?? null,
      level: input.level ?? null,
    });

    if (input.statBlock) {
      await this.actors.createBase(scope, { campaignId: params.campaignId, assetId: asset.id }, input.statBlock);
    }

    return this.requireNpc(scope.tx, created.id);
  }

  /**
   * Asset fields first, then the person. `merged` names the fields of both that kept a newer value
   * from somebody else. The species is checked at the end of the action.
   */
  async updateNpc(
    scope: ActionScope,
    params: { found: NpcWithAsset; actorId: string; command: UpdateNpcDto },
  ): Promise<{ record: NpcWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, secretRevealed, statBlock, ...fields } = params.command;
    const { npc, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived persons cannot be modified", { assetId: asset.id });
    }

    if (fields.locationAssetId !== undefined && fields.locationAssetId !== npc.locationAssetId) {
      await this.assertLocation(scope.tx, npc.campaignId, fields.locationAssetId);
    }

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

    // A species is one or the other: naming one clears the other.
    if (typeof set.speciesAssetId === "string" && set.speciesText === undefined) {
      set.speciesText = null;
    }

    if (typeof set.speciesText === "string" && set.speciesAssetId === undefined) {
      set.speciesAssetId = null;
    }

    if (secretRevealed !== undefined) {
      // Revealing again keeps the time of the first reveal; a changed text of a revealed secret stays revealed.
      set.secretRevealedAt = secretRevealed ? (npc.secretRevealedAt ?? new Date()) : null;
    } else if (set.secret === null) {
      // Without a secret there is nothing revealed.
      set.secretRevealedAt = null;
    }

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedNpc, npc.id, async (current) => {
        let completed = await withBaseGroup(
          scope,
          this.trackedNpc,
          current,
          ["speciesAssetId", "speciesText"],
          set,
          expectedVersion,
        );
        completed = await withBaseGroup(
          scope,
          this.trackedNpc,
          current,
          ["secret", "secretRevealedAt"],
          completed,
          expectedVersion,
        );

        return { set: completed, baseVersion: expectedVersion };
      });

      merged.push(...result.merged.map((field) => ROW_FIELD_NAMES[field] ?? field));
      if (npc.secretRevealedAt === null && result.row.secretRevealedAt !== null) {
        // The chronicle: the players who read the npc learn its secret now.
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.secretRevealed,
            npc.campaignId,
            { kind: "NPC", code: "content.secretRevealed", params: { assetType: asset.assetType }, subjectAssetId: asset.id, visibility: "PLAYERS" },
            { npcId: npc.id },
          ),
        );
      }
      if (result.row.attitude !== npc.attitude) {
        // Players never see a person's attitude towards the group.
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.attitudeChanged,
            npc.campaignId,
            { kind: "NPC", code: "npc.attitude", params: { from: npc.attitude, to: result.row.attitude }, subjectAssetId: asset.id, visibility: "GM_ONLY" },
            { npcId: npc.id },
          ),
        );
      }
    }

    if (statBlock !== undefined) {
      merged.push(...(await this.changeStatBlock(scope, params.found, statBlock)));
    }

    return { record: await this.requireNpc(scope.tx, npc.id), merged };
  }

  /**
   * Adds, changes or removes the person's stat block. What the client edited must still be what the
   * person has: adding to a person that has one now, or changing one that is gone, is a 412.
   */
  private async changeStatBlock(
    scope: ActionScope,
    found: NpcWithAsset,
    change: NonNullable<UpdateNpcDto["statBlock"]> | null,
  ): Promise<string[]> {
    const actor = (await this.statBlocksOf([found], scope.tx)).get(found.asset.id);

    if (change === null) {
      if (actor) await this.actors.deleteBase(scope, actor.id);
      return [];
    }

    const { expectedVersion, ...parts } = change;

    if (expectedVersion === null) {
      if (actor) {
        throw new VersionConflictError("The person has a stat block already", { currentVersion: actor.version });
      }

      await this.actors.createBase(scope, { campaignId: found.npc.campaignId, assetId: found.asset.id }, parts);
      return [];
    }

    if (!actor) {
      throw new VersionConflictError("The person has no stat block anymore", { currentVersion: null });
    }

    const result = await this.actors.updateStatBlock(scope, actor.id, { ...parts, expectedVersion });

    return result.merged.map((part) => `statBlock.${part}`);
  }

  /**
   * Where a person is staying must be an active place of the campaign when it is set. It is no
   * reference: archiving the place later stays possible, and the person keeps naming it.
   */
  private async assertLocation(db: AppDatabase, campaignId: string, locationAssetId: string | null): Promise<void> {
    if (locationAssetId === null) {
      return;
    }

    const [place] = (await this.assets.findMany([locationAssetId], db)).values();

    if (!place || place.assetType !== "LOCATION" || place.campaignId !== campaignId) {
      throw locationIssue("LOCATION_MISSING", "The place doesn't exist");
    }

    if (place.status === "ARCHIVED") {
      throw locationIssue("LOCATION_ARCHIVED", "Persons can't move into archived places");
    }
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /** What a person refers to: its species (`SPECIES`), so the species can't be archived meanwhile. */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    return found?.npc.speciesAssetId
      ? [{ assetId: found.npc.speciesAssetId, path: ["speciesAssetId"], kind: "SPECIES" }]
      : [];
  }

  /**
   * The check of a person at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its species is a species the campaign may use.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found?.npc.speciesAssetId) {
      return;
    }

    await this.assertSpecies(found.npc, db);
  }

  private async assertSpecies(npc: NpcRow, db: AppDatabase): Promise<void> {
    const { missing, issues } = await this.assets.collectReferenceIssues(
      db,
      {
        assetId: npc.assetId,
        campaignId: npc.campaignId,
        campaignRulesetId: await this.campaignAccess.findRulesetId(npc.campaignId, db),
      },
      [{ assetId: npc.speciesAssetId as string, path: ["speciesAssetId"], assetTypes: ["SPECIES"] }],
    );

    if (missing.length > 0) {
      throw new NotFoundError("Species not found");
    }

    if (issues.length > 0) {
      throw new ConflictError("The species can't be used", { issues });
    }
  }
}

function locationIssue(code: string, message: string): ConflictError {
  return new ConflictError(message, { issues: [{ path: ["locationAssetId"], code, message }] });
}
