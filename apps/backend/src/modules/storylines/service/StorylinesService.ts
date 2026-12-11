import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { CreateStorylineDto } from "#src/modules/storylines/domain/dto/CreateStorylineDto";
import type { CreateStorylineSectionDto } from "#src/modules/storylines/domain/dto/CreateStorylineSectionDto";
import {
  type ResponseStorylineDto,
  storylineParts,
  toStorylineResponse,
} from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import {
  type ResponseStorylineSectionDto,
  sectionParts,
  type StorylineRefDto,
  type StorylineSectionSummaryDto,
  toStorylineSectionResponse,
  toStorylineSectionSummary,
} from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import type { UpdateStorylineDto } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { UpdateStorylineSectionDto } from "#src/modules/storylines/domain/dto/UpdateStorylineSectionDto";
import type {
  StorylineSectionWithAsset,
  StorylinesRepository,
  StorylineWithAsset,
} from "#src/modules/storylines/domain/repository/StorylinesRepository";
import { createTrackedStoryline, type TrackedStoryline } from "#src/modules/storylines/history/TrackedStoryline";
import {
  createTrackedStorylineSection,
  type TrackedStorylineSection,
} from "#src/modules/storylines/history/TrackedStorylineSection";

const STORYLINE_NOT_FOUND = "Storyline not found";
const SECTION_NOT_FOUND = "Scene not found";

/** Fields of the asset that storylines and scenes show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

type StorylinePath = { campaignId: string; storylineId: string };
type SectionPath = StorylinePath & { sectionId: string };

/** The types of storylines for the shared write use cases (`CreateContentUseCase` …). */
export type StorylineContent = {
  path: StorylinePath;
  found: StorylineWithAsset;
  record: StorylineWithAsset;
  create: CreateStorylineDto;
  update: UpdateStorylineDto;
};

/** A new scene names its storyline (from the path) besides its fields. */
type CreateSectionCommand = CreateStorylineSectionDto & { storylineId: string };

/** The types of scenes for the shared write use cases. */
export type StorylineSectionContent = {
  path: SectionPath;
  found: StorylineSectionWithAsset;
  record: StorylineSectionWithAsset;
  create: CreateSectionCommand;
  update: UpdateStorylineSectionDto;
};

/** A problem of a storyline's graph, named at the storyline (`path`) and, where it has one, at the scene. */
type GraphIssue = {
  path: (string | number)[];
  code: string;
  message: string;
  sectionId?: string;
  connectionKey?: string;
  outcomeKey?: string;
};

/** Content a scene names that must exist when it is written. */
type NamedCheck = { assetId: string; path: (string | number)[]; types: readonly string[] };

/**
 * The storylines of a campaign, each an asset of type `STORYLINE`, and their scenes, each an asset of
 * type `STORYLINE_SECTION`. Only game masters and editors read them (players learn of a story through
 * play, which comes with the game table). The storyline holds its acts and the connections between
 * its scenes; whether they fit the scenes is checked at the end of every action that touched the
 * storyline or one of its scenes (`verifyGraph`). Archiving a storyline takes its active scenes along
 * and restoring it brings back exactly those; a scene archives on its own only while no connection
 * touches it.
 */
export class StorylinesService {
  public readonly trackedStoryline: TrackedStoryline;
  public readonly trackedSection: TrackedStorylineSection;
  /** Loading and writing storylines for the shared write use cases. */
  public readonly storylineWriter: ContentWriter<StorylineContent>;
  /** Loading and writing scenes for the shared write use cases. */
  public readonly sectionWriter: ContentWriter<StorylineSectionContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: StorylinesRepository,
    public readonly assets: PublicService<AssetsService>,
    campaignAccess: CampaignAccessPort,
  ) {
    const resolveRole = async (campaignId: string, actorId: string, tx: AppDatabase) =>
      campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx));

    this.trackedStoryline = createTrackedStoryline({
      resolveRole,
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived storylines cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.trackedSection = createTrackedStorylineSection({
      resolveRole,
      assertChangeable: async (row, tx) => {
        // Deleting goes with its asset (deleted first), archived or not.
        if (row.deletedAt) return;

        const asset = await assets.requireAsset(tx, row.assetId);
        const storyline = await this.requireStoryline(tx, row.storylineId);

        if (asset.status === "ARCHIVED" || storyline.asset.status === "ARCHIVED") {
          throw new ConflictError("Archived scenes and scenes of archived storylines cannot be modified", {
            assetId: asset.id,
          });
        }
      },
    });

    const storylineBase = assetContentWriter<StorylineContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignStoryline(db, path),
      create: (scope, owner, command) => this.createStoryline(scope, owner, command),
      update: (scope, change) => this.updateStoryline(scope, change),
      reload: (db, found) => this.requireStoryline(db, found.storyline.id),
    });
    this.storylineWriter = {
      ...storylineBase,
      archive: (scope, change) => this.archiveStoryline(scope, change),
      restore: (scope, change) => this.restoreStoryline(scope, change),
    };

    const sectionBase = assetContentWriter<StorylineSectionContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignSection(db, path),
      create: (scope, owner, command) => this.createSection(scope, owner, command),
      update: (scope, change) => this.updateSection(scope, change),
      reload: (db, found) => this.requireSection(db, found.section.id),
    });
    // The storyline is share-locked first, so its connections can't change while a scene leaves or
    // comes back (the archive guard and the check read them).
    this.sectionWriter = {
      ...sectionBase,
      archive: async (scope, change) => {
        await this.repository.lockStoryline(scope.tx, change.found.section.storylineId, "share");
        return sectionBase.archive(scope, change);
      },
      restore: async (scope, change) => {
        await this.repository.lockStoryline(scope.tx, change.found.section.storylineId, "share");
        return sectionBase.restore(scope, change);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireStoryline(db: AppDatabase, storylineId: string): Promise<StorylineWithAsset> {
    const found = await this.repository.findStorylineById(db, storylineId);

    if (!found) {
      throw new NotFoundError(STORYLINE_NOT_FOUND);
    }

    return found;
  }

  /** A storyline of the campaign; those of other campaigns are 404. */
  async requireCampaignStoryline(db: AppDatabase, path: StorylinePath): Promise<StorylineWithAsset> {
    const found = await this.requireStoryline(db, path.storylineId);

    if (found.storyline.campaignId !== path.campaignId) {
      throw new NotFoundError(STORYLINE_NOT_FOUND);
    }

    return found;
  }

  /** A storyline the viewer manages (game masters, editors, administrators; the route keeps players out). */
  async requireReadableStoryline(
    access: ContentAccess,
    path: StorylinePath,
    db: AppDatabase = this.db,
  ): Promise<StorylineWithAsset> {
    const found = await this.requireCampaignStoryline(db, path);

    await access.require("MANAGE", found.asset, STORYLINE_NOT_FOUND, db);

    return found;
  }

  async requireSection(db: AppDatabase, sectionId: string): Promise<StorylineSectionWithAsset> {
    const found = await this.repository.findSectionById(db, sectionId);

    if (!found) {
      throw new NotFoundError(SECTION_NOT_FOUND);
    }

    return found;
  }

  /** A scene of the storyline of the campaign; any other is 404. */
  async requireCampaignSection(db: AppDatabase, path: SectionPath): Promise<StorylineSectionWithAsset> {
    const found = await this.requireSection(db, path.sectionId);

    if (found.section.campaignId !== path.campaignId || found.section.storylineId !== path.storylineId) {
      throw new NotFoundError(SECTION_NOT_FOUND);
    }

    return found;
  }

  async requireReadableSection(
    access: ContentAccess,
    path: SectionPath,
    db: AppDatabase = this.db,
  ): Promise<StorylineSectionWithAsset> {
    const found = await this.requireCampaignSection(db, path);

    await access.require("MANAGE", found.asset, SECTION_NOT_FOUND, db);

    return found;
  }

  /** The storylines (`archived`: the archived ones instead), by name. */
  async listStorylines(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; assetId?: string | undefined },
    db: AppDatabase = this.db,
  ): Promise<StorylineWithAsset[]> {
    return this.repository.listStorylines(db, {
      campaignId: input.campaignId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });
  }

  /** Every scene of the storylines (archived ones too), by storyline id. */
  async sectionsOf(
    storylineIds: readonly string[],
    db: AppDatabase = this.db,
  ): Promise<Map<string, StorylineSectionSummaryDto[]>> {
    const result = new Map<string, StorylineSectionSummaryDto[]>(storylineIds.map((id) => [id, []]));

    for (const row of await this.repository.listSectionsOf(db, storylineIds)) {
      result.get(row.section.storylineId)?.push(toStorylineSectionSummary(row));
    }

    return result;
  }

  /** The scenes of the campaign (`archived`: the archived ones instead), by name. */
  async listSections(
    access: ContentAccess,
    input: {
      campaignId: string;
      archived?: boolean | undefined;
      assetId?: string | undefined;
      involvedAssetId?: string | undefined;
    },
    db: AppDatabase = this.db,
  ): Promise<StorylineSectionWithAsset[]> {
    return this.repository.listSections(db, {
      campaignId: input.campaignId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      involvedAssetId: input.involvedAssetId,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });
  }

  /** Storylines by id, for naming the storyline of listed scenes. */
  async storylinesByIds(ids: readonly string[], db: AppDatabase = this.db): Promise<Map<string, StorylineWithAsset>> {
    const rows = await Promise.all([...new Set(ids)].map((id) => this.repository.findStorylineById(db, id)));

    return new Map(rows.flatMap((row) => (row ? [[row.storyline.id, row] as const] : [])));
  }

  /** The content scenes name (place, and the places, persons and encounters of their steps), by current name. */
  async referencesOf(rows: readonly StorylineSectionWithAsset[], db: AppDatabase = this.db): Promise<StorylineRefDto[]> {
    return this.namesOf(rows.flatMap(({ section }) => namedIdsOf(section)), db);
  }

  /** The full answer about a storyline: with every scene and the places they play at. */
  async toStorylineResponse(found: StorylineWithAsset, db: AppDatabase = this.db): Promise<ResponseStorylineDto> {
    const rows = await this.repository.listSectionsOf(db, [found.storyline.id]);
    const places = rows.flatMap(({ section }) => (section.locationAssetId ? [section.locationAssetId] : []));

    return toStorylineResponse(found, rows.map(toStorylineSectionSummary), await this.namesOf(places, db));
  }

  private async namesOf(ids: readonly string[], db: AppDatabase): Promise<StorylineRefDto[]> {
    const found = await this.assets.findMany([...new Set(ids)], db);

    return [...found.values()].map((asset) => ({ assetId: asset.id, assetType: asset.assetType, name: asset.title }));
  }

  /** The full answer about a scene: its storyline, the connections from and to it, what it names. */
  async toSectionResponse(found: StorylineSectionWithAsset, db: AppDatabase = this.db): Promise<ResponseStorylineSectionDto> {
    const storyline = await this.requireStoryline(db, found.section.storylineId);
    const siblings = new Map(
      (await this.repository.listSectionsOf(db, [storyline.storyline.id])).map((row) => [row.section.id, row]),
    );
    const references = await this.referencesOf([found], db);
    const { connections } = storylineParts(storyline.storyline);
    const end = (sectionId: string, connection: (typeof connections)[number]) => {
      const other = siblings.get(sectionId);

      return other
        ? [
            {
              key: connection.key,
              sectionId,
              assetId: other.asset.id,
              name: other.asset.title,
              kind: other.section.kind,
              status: other.asset.status,
              outcomeKeys: connection.outcomeKeys,
              note: connection.note,
            },
          ]
        : [];
    };

    return toStorylineSectionResponse(found, {
      storyline,
      connections: {
        outgoing: connections
          .filter((connection) => connection.fromSectionId === found.section.id)
          .flatMap((connection) => end(connection.toSectionId, connection)),
        incoming: connections
          .filter((connection) => connection.toSectionId === found.section.id)
          .flatMap((connection) => end(connection.fromSectionId, connection)),
      },
      references,
    });
  }

  /** Edit routes of storylines for asset-links, for all of one request in one query. */
  async findStorylineEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findStorylineIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/storylines/${id}`]));
  }

  /** Edit routes of scenes for asset-links. */
  async findSectionEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findSectionIdsByAssetIds(db, input.assetIds);

    return new Map(
      [...ids].map(([assetId, { id, storylineId }]) => [
        assetId,
        `${editRoutePrefix(input.campaignId)}/storylines/${storylineId}/sections/${id}`,
      ]),
    );
  }

  // ---------------------------------------------------------------------------
  // Writing storylines
  // ---------------------------------------------------------------------------

  async createStoryline(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateStorylineDto,
  ): Promise<StorylineWithAsset> {
    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "STORYLINE",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "storyline" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedStoryline, {
      campaignId: params.campaignId,
      assetId: asset.id,
      structure: input.structure,
      state: input.state,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      acts: input.acts,
      connections: [],
    });

    return this.requireStoryline(scope.tx, created.id);
  }

  /**
   * The storyline's row is locked first (as archiving does), then asset fields, then the storyline.
   * `merged` names the fields of both that kept a newer value from somebody else.
   */
  async updateStoryline(
    scope: ActionScope,
    params: { found: StorylineWithAsset; actorId: string; command: UpdateStorylineDto },
  ): Promise<{ record: StorylineWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, ...fields } = params.command;
    const { storyline, asset } = params.found;

    await this.repository.lockStoryline(scope.tx, storyline.id, "update");

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived storylines cannot be modified", { assetId: asset.id });
    }

    const merged = await this.updateAssetFields(scope, {
      assetId: asset.id,
      actorId: params.actorId,
      expectedAssetVersion,
      fields,
    });
    const set = ownFields(fields);

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedStoryline, storyline.id, () => ({ set, baseVersion: expectedVersion }));

      merged.push(...result.merged);
    }

    return { record: await this.requireStoryline(scope.tx, storyline.id), merged };
  }

  /** Archives the storyline with every scene that is still active; they remember it, so restoring brings them back. */
  private async archiveStoryline(
    scope: ActionScope,
    change: { found: StorylineWithAsset; expectedAssetVersion: number },
  ): Promise<StorylineWithAsset> {
    const { storyline } = change.found;

    await this.repository.lockStoryline(scope.tx, storyline.id, "update");

    for (const { section, asset } of await this.repository.listSectionsOf(scope.tx, [storyline.id])) {
      if (asset.status === "ARCHIVED") continue;

      await scope.change(this.trackedSection, section.id, () => ({ set: { archivedWithStoryline: true } }));
      await this.assets.archiveBase(scope, { assetId: asset.id, expectedVersion: asset.version });
    }

    await this.assets.archiveBase(scope, { assetId: change.found.asset.id, expectedVersion: change.expectedAssetVersion });

    return this.requireStoryline(scope.tx, storyline.id);
  }

  /** Restores the storyline and the scenes its archiving took along (not those archived on their own before). */
  private async restoreStoryline(
    scope: ActionScope,
    change: { found: StorylineWithAsset; expectedAssetVersion: number },
  ): Promise<StorylineWithAsset> {
    const { storyline } = change.found;

    await this.repository.lockStoryline(scope.tx, storyline.id, "update");
    await this.assets.restoreBase(scope, { assetId: change.found.asset.id, expectedVersion: change.expectedAssetVersion });

    for (const { section, asset } of await this.repository.listSectionsOf(scope.tx, [storyline.id])) {
      if (!section.archivedWithStoryline) continue;

      if (asset.status === "ARCHIVED") {
        await this.assets.restoreBase(scope, { assetId: asset.id, expectedVersion: asset.version });
      }
      await scope.change(this.trackedSection, section.id, () => ({ set: { archivedWithStoryline: false } }));
    }

    return this.requireStoryline(scope.tx, storyline.id);
  }

  // ---------------------------------------------------------------------------
  // Writing scenes
  // ---------------------------------------------------------------------------

  /** Asset and scene in the transaction of the action, in a storyline that isn't archived. */
  async createSection(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateSectionCommand,
  ): Promise<StorylineSectionWithAsset> {
    const storyline = await this.requireCampaignStoryline(scope.tx, {
      campaignId: params.campaignId,
      storylineId: input.storylineId,
    });

    await this.repository.lockStoryline(scope.tx, storyline.storyline.id, "share");
    await this.assertNamed(scope.tx, params.campaignId, namedChecks(input));

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "STORYLINE_SECTION",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "scene" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedSection, {
      campaignId: params.campaignId,
      assetId: asset.id,
      storylineId: storyline.storyline.id,
      actKey: input.actKey,
      kind: input.kind,
      endKind: input.endKind,
      locationAssetId: input.locationAssetId ?? null,
      description: input.description,
      readAloud: input.readAloud,
      gmNotes: input.gmNotes ?? null,
      epilogue: input.epilogue,
      outcomes: input.outcomes,
      steps: input.steps,
      archivedWithStoryline: false,
    });

    return this.requireSection(scope.tx, created.id);
  }

  /** The storyline is share-locked first, then asset fields, then the scene. */
  async updateSection(
    scope: ActionScope,
    params: { found: StorylineSectionWithAsset; actorId: string; command: UpdateStorylineSectionDto },
  ): Promise<{ record: StorylineSectionWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, ...fields } = params.command;
    const { section, asset } = params.found;

    await this.repository.lockStoryline(scope.tx, section.storylineId, "share");

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived scenes cannot be modified", { assetId: asset.id });
    }

    await this.assertNamed(scope.tx, section.campaignId, namedChecks(fields));

    const merged = await this.updateAssetFields(scope, {
      assetId: asset.id,
      actorId: params.actorId,
      expectedAssetVersion,
      fields,
    });
    const set = ownFields(fields);

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedSection, section.id, () => ({ set, baseVersion: expectedVersion }));

      merged.push(...result.merged);
    }

    return { record: await this.requireSection(scope.tx, section.id), merged };
  }

  /**
   * Deletes a scene for good, archived or not, only while no connection touches it and nothing uses
   * or links it (the kernel's delete guards). No undo.
   */
  async purgeSection(
    scope: ActionScope,
    params: { found: StorylineSectionWithAsset; expectedAssetVersion: number },
  ): Promise<void> {
    await this.repository.lockStoryline(scope.tx, params.found.section.storylineId, "share");
    await this.assets.deleteBase(scope, { assetId: params.found.asset.id, expectedVersion: params.expectedAssetVersion });
    await scope.softDelete(this.trackedSection, params.found.section.id);
  }

  private async updateAssetFields(
    scope: ActionScope,
    params: { assetId: string; actorId: string; expectedAssetVersion: number; fields: Record<string, unknown> },
  ): Promise<string[]> {
    const patch = Object.fromEntries(
      Object.entries(ASSET_FIELDS)
        .filter(([key]) => params.fields[key] !== undefined)
        .map(([key, column]) => [column, params.fields[key]]),
    );

    if (Object.keys(patch).length === 0) {
      return [];
    }

    const result = await this.assets.updateMetadata(scope, {
      assetId: params.assetId,
      expectedVersion: params.expectedAssetVersion,
      actorId: params.actorId,
      patch,
    });

    return result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field);
  }

  /** Place, persons and encounters a scene names must be active content of the right kind in this campaign. */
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
      if (asset.status === "ARCHIVED") {
        return [{ path: check.path, code: "REFERENCE_ARCHIVED", message: "The content is archived" }];
      }
      return [];
    });

    if (issues.length > 0) {
      throw new ConflictError("The scene names content it can't name", { issues });
    }
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /** The check of a storyline at the end of every action that touched it: its graph fits its scenes. */
  async verifyStorylineContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findStorylinesByAssetIds(db, [asset.id])).get(asset.id);

    if (found) {
      await this.verifyGraph(db, found.storyline.id);
    }
  }

  /**
   * The check of a scene at the end of every action that touched it (also when it is restored): its
   * storyline isn't archived and the storyline's graph still fits (its act exists, no connection
   * starts from an outcome it no longer has).
   */
  async verifySectionContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findSectionsByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) return;

    const storyline = await this.requireStoryline(db, found.section.storylineId);

    if (storyline.asset.status === "ARCHIVED") {
      throw new ConflictError("The scene's storyline is archived", {
        issues: [{ path: ["storylineId"], code: "STORYLINE_ARCHIVED", message: "The storyline is archived" }],
      });
    }

    await this.verifyGraph(db, storyline.storyline.id);
  }

  /**
   * Whether the storyline's acts and connections fit its scenes: connections join two scenes of the
   * storyline that aren't archived, never start from an end, and name only outcomes their first scene
   * has; every active scene lies in an act of the storyline (or none); at most one active start; a
   * linear storyline has at most one outcome and one way on per scene. Cycles and many ways are fine.
   */
  async verifyGraph(db: AppDatabase, storylineId: string): Promise<void> {
    const storyline = await this.requireStoryline(db, storylineId);

    if (storyline.asset.status === "ARCHIVED") return;

    const { acts, connections } = storylineParts(storyline.storyline);
    const sections = new Map(
      (await this.repository.listSectionsOf(db, [storylineId])).map((row) => [row.section.id, row]),
    );
    const actKeys = new Set(acts.map((act) => act.key));
    const issues: GraphIssue[] = [];
    const outgoing = new Map<string, number>();

    connections.forEach((connection, index) => {
      const from = sections.get(connection.fromSectionId);
      const to = sections.get(connection.toSectionId);
      const at = { connectionKey: connection.key };

      for (const [end, side] of [
        [from, "fromSectionId"],
        [to, "toSectionId"],
      ] as const) {
        if (!end) {
          issues.push({ path: ["connections", index, side], code: "CONNECTION_SECTION_MISSING", message: "The scene doesn't exist", ...at });
        } else if (end.asset.status === "ARCHIVED") {
          issues.push({
            path: ["connections", index, side],
            code: "CONNECTION_SECTION_ARCHIVED",
            message: "The scene is archived",
            sectionId: end.section.id,
            ...at,
          });
        }
      }

      if (!from) return;

      outgoing.set(from.section.id, (outgoing.get(from.section.id) ?? 0) + 1);

      if (from.section.kind === "END") {
        issues.push({
          path: ["connections", index, "fromSectionId"],
          code: "CONNECTION_FROM_END",
          message: "Nothing leads on from an end",
          sectionId: from.section.id,
          ...at,
        });
      }

      const outcomes = new Set(sectionParts(from.section).outcomes.map((outcome) => outcome.key));

      for (const outcomeKey of connection.outcomeKeys.filter((key) => !outcomes.has(key))) {
        issues.push({
          path: ["connections", index, "outcomeKeys"],
          code: "OUTCOME_MISSING",
          message: "The scene has no such outcome",
          sectionId: from.section.id,
          outcomeKey,
          ...at,
        });
      }
    });

    const active = [...sections.values()].filter((row) => row.asset.status !== "ARCHIVED");

    for (const { section } of active) {
      if (section.actKey !== null && !actKeys.has(section.actKey)) {
        issues.push({ path: ["acts"], code: "ACT_MISSING", message: "The scene's act doesn't exist", sectionId: section.id });
      }
    }

    const starts = active.filter(({ section }) => section.kind === "START");

    if (starts.length > 1) {
      for (const { section } of starts.slice(1)) {
        issues.push({ path: ["kind"], code: "START_TWICE", message: "A storyline starts at one scene", sectionId: section.id });
      }
    }

    if (storyline.storyline.structure === "LINEAR") {
      for (const { section } of active.filter((row) => row.section.kind !== "END")) {
        if (sectionParts(section).outcomes.length > 1) {
          issues.push({
            path: ["structure"],
            code: "LINEAR_OUTCOMES",
            message: "In a linear storyline a scene has at most one outcome",
            sectionId: section.id,
          });
        }
        if ((outgoing.get(section.id) ?? 0) > 1) {
          issues.push({
            path: ["structure"],
            code: "LINEAR_CONNECTIONS",
            message: "In a linear storyline a scene leads on one way",
            sectionId: section.id,
          });
        }
      }
    }

    if (issues.length > 0) {
      throw new ConflictError("The storyline's scenes and connections don't fit together", { issues });
    }
  }

  /**
   * A scene leaves (archived or deleted) only while no connection of its storyline touches it;
   * archiving the storyline takes its scenes along, which is fine. Refuses with
   * `details.reason` `sectionConnected` and the keys of the connections.
   */
  async assertSectionUnconnected(asset: AssetRow, db: AppDatabase, options: { whileStorylineActive: boolean }): Promise<void> {
    if (asset.assetType !== "STORYLINE_SECTION") return;

    const found = (await this.repository.findSectionsByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) return;

    const storyline = await this.requireStoryline(db, found.section.storylineId);

    if (options.whileStorylineActive && storyline.asset.status === "ARCHIVED") return;

    const keys = storylineParts(storyline.storyline)
      .connections.filter(
        (connection) => connection.fromSectionId === found.section.id || connection.toSectionId === found.section.id,
      )
      .map((connection) => connection.key);

    if (keys.length > 0) {
      throw new ConflictError("Connections of the storyline still lead to or from the scene", {
        reason: "sectionConnected",
        connectionKeys: keys,
      });
    }
  }
}

/** The fields of a command that belong to the module's own row (not the asset's), as sent. */
function ownFields(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS)));
}

/** Ids of everything a scene names: its place and the places, persons and encounters of its steps. */
function namedIdsOf(section: StorylineSectionWithAsset["section"]): string[] {
  return [
    section.locationAssetId,
    ...sectionParts(section).steps.flatMap((step) => [step.locationAssetId, step.npcAssetId, step.encounterAssetId]),
  ].flatMap((id) => (id ? [id] : []));
}

/** The named content of a create or update command that must exist (only fields it sends). */
function namedChecks(input: {
  locationAssetId?: string | null | undefined;
  steps?: { locationAssetId: string | null; npcAssetId: string | null; encounterAssetId: string | null }[] | undefined;
}): NamedCheck[] {
  const checks: NamedCheck[] = [];

  if (input.locationAssetId) {
    checks.push({ assetId: input.locationAssetId, path: ["locationAssetId"], types: ["LOCATION"] });
  }
  (input.steps ?? []).forEach((step, index) => {
    if (step.locationAssetId) {
      checks.push({ assetId: step.locationAssetId, path: ["steps", index, "locationAssetId"], types: ["LOCATION"] });
    }
    if (step.npcAssetId) {
      checks.push({ assetId: step.npcAssetId, path: ["steps", index, "npcAssetId"], types: ["NPC"] });
    }
    if (step.encounterAssetId) {
      checks.push({ assetId: step.encounterAssetId, path: ["steps", index, "encounterAssetId"], types: ["ENCOUNTER"] });
    }
  });

  return checks;
}
