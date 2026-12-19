import type { ContentLanguage } from "#core/content/language";
import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import { CHALLENGE_RATINGS, type ChallengeRating } from "#core/rules/vocabulary";
import type { ActorRow, ActorsService } from "#src/modules/actors/index";
import {
  assetContentWriter,
  type AssetsService,
  type ContentAccess,
  type ContentReference,
  type ContentWriter,
  slugify,
  type AssetRow,
} from "#src/modules/assets/index";
import { MonsterLootSchema } from "#src/modules/monsters/domain/dto/BaseMonsterDto";
import type { CreateMonsterDto } from "#src/modules/monsters/domain/dto/CreateMonsterDto";
import {
  experienceOf,
  type MonsterView,
  type ResponseMonsterFullDto,
  type ResponseMonsterPlayerDto,
  toMonsterFullResponse,
  toMonsterPlayerResponse,
} from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import type { UpdateMonsterDto } from "#src/modules/monsters/domain/dto/UpdateMonsterDto";
import type {
  MonsterRow,
  MonstersRepository,
  MonsterWithAsset,
} from "#src/modules/monsters/domain/repository/MonstersRepository";
import { createTrackedMonster, type TrackedMonster } from "#src/modules/monsters/history/TrackedMonster";

const NOT_FOUND = "Monster not found";

/** Fields of the asset that monsters show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/** The types of monsters for the shared write use cases (`CreateContentUseCase` …). */
export type MonsterContent = {
  path: { campaignId: string; monsterId: string };
  found: MonsterWithAsset;
  record: MonsterWithAsset;
  create: CreateMonsterDto;
  update: UpdateMonsterDto;
};

/**
 * The monsters of a campaign, each an asset of type `MONSTER` (`STORY` content: players learn of a
 * monster through a content share, as far as its knowledge level reveals it). The asset holds name,
 * summary and status, the monster row challenge rating, habitats, texts and loot, and its actor the
 * stat block. Loot items are references of kind `LOOT`, so they stay in use.
 */
export class MonstersService {
  public readonly trackedMonster: TrackedMonster;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<MonsterContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: MonstersRepository,
    public readonly assets: PublicService<AssetsService>,
    private readonly actors: PublicService<ActorsService>,
    private readonly campaignAccess: CampaignAccessPort,
  ) {
    this.trackedMonster = createTrackedMonster({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived monsters cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<MonsterContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignMonster(db, path),
      create: (scope, owner, command) => this.createMonster(scope, owner, command),
      update: (scope, change) => this.updateMonster(scope, change),
      reload: (db, found) => this.requireMonster(db, found.monster.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireMonster(db: AppDatabase, monsterId: string): Promise<MonsterWithAsset> {
    const found = await this.repository.findById(db, monsterId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A monster of the campaign; those of other campaigns are 404. */
  async requireCampaignMonster(
    db: AppDatabase,
    path: { campaignId: string; monsterId: string },
  ): Promise<MonsterWithAsset> {
    const found = await this.requireMonster(db, path.monsterId);

    if (found.monster.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A monster of the campaign the viewer reads: all for the full view, shared active ones for players. */
  async requireReadableMonster(
    access: ContentAccess,
    path: { campaignId: string; monsterId: string },
    db: AppDatabase = this.db,
  ): Promise<MonsterWithAsset> {
    const found = await this.requireCampaignMonster(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND);

    return found;
  }

  /** The monsters the viewer reads (`archived`: the archived ones instead), by name. */
  async list(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; assetId?: string | undefined; language?: readonly ContentLanguage[] | undefined },
    db: AppDatabase = this.db,
  ): Promise<MonsterWithAsset[]> {
    return this.repository.list(db, {
      campaignId: input.campaignId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined, language: input.language }),
    });
  }

  /** Each monster with its stat block and the names of its loot items. */
  async viewsOf(rows: readonly MonsterWithAsset[], db: AppDatabase = this.db): Promise<MonsterView[]> {
    const actors = await this.actors.findByAssetIds(
      db,
      rows.map(({ asset }) => asset.id),
    );
    const items = await this.assets.findMany(
      rows.flatMap(({ monster }) => MonsterLootSchema.parse(monster.loot).items.map((item) => item.itemAssetId)),
      db,
    );
    const itemNames = new Map([...items.values()].map((item) => [item.id, item.title]));

    return rows.map((row) => {
      const actor = actors.get(row.asset.id);

      if (!actor) {
        throw new NotFoundError("The monster's stat block is missing");
      }

      return { ...row, statBlock: this.statBlockOf(row.monster, actor), itemNames };
    });
  }

  /** The full view of a monster, for the answers of writes, in the action's transaction. */
  async toFullResponse(found: MonsterWithAsset, db: AppDatabase): Promise<ResponseMonsterFullDto> {
    const [view] = await this.viewsOf([found], db);

    return toMonsterFullResponse(view as MonsterView);
  }

  /** The player view of a monster, for shares and the editors' preview of them (`ContentPlayerView.load`). */
  async loadPlayerView(
    input: { campaignId: string; assetId: string },
    db: AppDatabase,
  ): Promise<ResponseMonsterPlayerDto | null> {
    const found = (await this.repository.findByAssetIds(db, [input.assetId])).get(input.assetId);

    if (!found || found.monster.campaignId !== input.campaignId) {
      return null;
    }

    const [view] = await this.viewsOf([found], db);

    return toMonsterPlayerResponse(view as MonsterView);
  }

  /** Edit routes for asset-links, for all monsters of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map(
      [...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/monsters/${id}`]),
    );
  }

  private statBlockOf(monster: MonsterRow, actor: ActorRow) {
    return this.actors.toResponse(actor, {
      proficiencyBonus: CHALLENGE_RATINGS[monster.challengeRating as ChallengeRating].proficiencyBonus,
    });
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** Asset, stat block and monster in the transaction of the action; any failure undoes all. */
  async createMonster(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateMonsterDto,
  ): Promise<MonsterWithAsset> {
    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "MONSTER",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "monster" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );
    const actor = await this.actors.createBase(scope, { campaignId: params.campaignId, assetId: asset.id }, input.statBlock);
    const created = await scope.create(this.trackedMonster, {
      campaignId: params.campaignId,
      assetId: asset.id,
      actorId: actor.id,
      challengeRating: input.challengeRating,
      experiencePoints: input.experiencePoints ?? null,
      habitats: input.habitats,
      epithet: input.epithet ?? null,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      loot: input.loot,
      sourceRef: null,
      knowledge: input.knowledge,
      revealedSections: input.revealedSections,
    });

    return this.requireMonster(scope.tx, created.id);
  }

  /**
   * A copy of a monster in the same campaign, with its own asset and stat block. It starts without
   * a share, tags or links; the import's `sourceRef` stays with the original.
   */
  /**
   * The experience each monster is worth (the given points or those of its challenge rating), by
   * asset id; assets without a monster are missing. For encounters weighing their opponents.
   */
  async experienceOf(assetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, number>> {
    const found = await this.repository.findByAssetIds(db, assetIds);

    return new Map([...found].map(([assetId, { monster }]) => [assetId, experienceOf(monster)]));
  }

  async duplicateMonster(
    scope: ActionScope,
    params: { actorId: string; source: MonsterWithAsset; name: string | undefined },
  ): Promise<MonsterWithAsset> {
    const { monster, asset } = params.source;
    const actor = (await this.actors.findByAssetIds(scope.tx, [asset.id])).get(asset.id);

    if (!actor) {
      throw new NotFoundError("The monster's stat block is missing");
    }

    return this.createMonster(
      scope,
      { actorId: params.actorId, campaignId: monster.campaignId },
      {
        name: params.name ?? asset.title,
        summary: asset.summary,
        status: asset.status === "DRAFT" ? "DRAFT" : "ACTIVE",
        challengeRating: monster.challengeRating as ChallengeRating,
        experiencePoints: monster.experiencePoints,
        habitats: monster.habitats as CreateMonsterDto["habitats"],
        epithet: monster.epithet,
        description: monster.description,
        gmNotes: monster.gmNotes,
        loot: MonsterLootSchema.parse(monster.loot),
        knowledge: monster.knowledge,
        revealedSections: monster.revealedSections as CreateMonsterDto["revealedSections"],
        statBlock: this.actors.statBlockOf(actor),
      },
    );
  }

  /**
   * Asset fields first, then the monster, then its stat block. `merged` names the fields that kept
   * a newer value from somebody else (stat block parts as `statBlock.<part>`).
   */
  async updateMonster(
    scope: ActionScope,
    params: { found: MonsterWithAsset; actorId: string; command: UpdateMonsterDto },
  ): Promise<{ record: MonsterWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, statBlock, ...fields } = params.command;
    const { monster, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived monsters cannot be modified", { assetId: asset.id });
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

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedMonster, monster.id, () => ({ set, baseVersion: expectedVersion }));

      merged.push(...result.merged);
    }

    if (statBlock) {
      const result = await this.actors.updateStatBlock(scope, monster.actorId, statBlock);

      merged.push(...result.merged.map((part) => `statBlock.${part}`));
    }

    return { record: await this.requireMonster(scope.tx, monster.id), merged };
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /** What a monster refers to: the items of its loot (`LOOT`), so they can't be archived meanwhile. */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    return found ? lootReferences(found.monster) : [];
  }

  /**
   * The check of a monster at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its loot names items the campaign may use.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);
    const references = found ? lootReferences(found.monster) : [];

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

function lootReferences(monster: MonsterRow): ContentReference[] {
  return MonsterLootSchema.parse(monster.loot).items.map((item, index) => ({
    assetId: item.itemAssetId,
    path: ["loot", "items", String(index), "itemAssetId"],
    kind: "LOOT",
  }));
}
