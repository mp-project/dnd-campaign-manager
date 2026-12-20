import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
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
import type { AudioModuleDependencies } from "#src/modules/audio/index";
import type { CampaignStateModuleDependencies } from "#src/modules/campaign-state/index";
import type { CreateStorylineDto } from "#src/modules/storylines/domain/dto/CreateStorylineDto";
import type { CreateStorylineSectionDto } from "#src/modules/storylines/domain/dto/CreateStorylineSectionDto";
import {
  type ResponseStorylineDto,
  type ResponseStorylinePositionsDto,
  type StorylinePredecessorDto,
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
import {
  effectOutcomeIssues,
  type StorylineEffectDto,
  type StorylineVariantDto,
} from "#src/modules/storylines/domain/dto/BaseStorylineSectionDto";
import type { SaveStorylinePositionsDto } from "#src/modules/storylines/domain/dto/SaveStorylinePositionsDto";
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
import { conditionLeaves, type StorylineCondition } from "#src/modules/storylines/domain/StorylineCondition";
import type { PlayedStoryline } from "#src/modules/storylines/domain/PlayedStoryline";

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

/** Content a scene or condition names that must exist when it is written. */
type NamedCheck = { assetId: string; path: (string | number)[]; types: readonly string[] };

/** A story flag a condition or effect names, which must exist when it is written. */
type FlagCheck = { flagId: string; path: (string | number)[] };

/** What a write names: content of the campaign and story flags. */
type NamedRefs = { content: NamedCheck[]; flags: FlagCheck[] };

/** Content the group has a reputation with. */
const REPUTATION_SUBJECTS = ["FACTION", "NPC", "LOCATION"] as const;

/** A connection as the checks read it (stored or sent). */
type ConnectionLike = { condition: StorylineCondition | null };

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
    private readonly campaignAccess: CampaignAccessPort,
    private readonly campaignState: CampaignStateModuleDependencies["service"],
    private readonly audio: AudioModuleDependencies["service"],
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
      assertChangeable: async (row, tx, current) => {
        // Deleting goes with its asset (deleted first), archived or not.
        if (row.deletedAt) return;
        // Removing an act takes archived scenes out of it, so they can come back without it.
        if (current && current.actKey !== null && row.actKey === null && onlyActLeft(current, row)) return;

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
    // The storyline is locked first, so its connections and its other scenes can't change while a
    // scene leaves or comes back (the archive guard and the check read them).
    this.sectionWriter = {
      ...sectionBase,
      archive: async (scope, change) => {
        await this.repository.lockStoryline(scope.tx, change.found.section.storylineId, "update");
        return sectionBase.archive(scope, change);
      },
      restore: async (scope, change) => {
        await this.repository.lockStoryline(scope.tx, change.found.section.storylineId, "update");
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

    await access.require("MANAGE", found.asset, STORYLINE_NOT_FOUND);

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

    await access.require("MANAGE", found.asset, SECTION_NOT_FOUND);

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
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }),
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
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }),
    });
  }

  /**
   * For the game table: the storyline of a scene of the campaign with its scenes and the ways between
   * them, as played (conditions, outcomes, variants); null when the scene is gone.
   */
  async playedGraphOf(campaignId: string, sectionId: string, db: AppDatabase = this.db): Promise<PlayedStoryline | null> {
    const found = await this.repository.findSectionById(db, sectionId);

    if (!found || found.section.campaignId !== campaignId) return null;

    const storyline = await this.requireStoryline(db, found.section.storylineId);
    const rows = await this.repository.listSectionsOf(db, [storyline.storyline.id]);

    return {
      id: storyline.storyline.id,
      assetId: storyline.asset.id,
      connections: storylineParts(storyline.storyline).connections,
      sections: rows.map(({ section, asset }) => {
        const { outcomes, steps, variants, entryCondition, effects } = sectionParts(section);

        return {
          id: section.id,
          assetId: asset.id,
          name: asset.title,
          active: asset.status !== "ARCHIVED",
          kind: section.kind,
          repeatable: section.repeatable,
          nextStorylineAssetId: section.nextStorylineAssetId,
          outcomeKeys: outcomes.map((outcome) => outcome.key),
          effects,
          stepKeys: [...new Set([...steps, ...variants.flatMap((variant) => variant.steps ?? [])].map((step) => step.key))],
          variants: variants.map(({ key, condition }) => ({ key, condition })),
          entryCondition,
        };
      }),
    };
  }

  /** For the game table: the scene whose asset this is, of the campaign and not archived; else null. */
  async playableSectionId(campaignId: string, sectionAssetId: string, db: AppDatabase = this.db): Promise<string | null> {
    const found = (await this.repository.findSectionsByAssetIds(db, [sectionAssetId])).get(sectionAssetId);

    return found && found.section.campaignId === campaignId && found.asset.status !== "ARCHIVED" ? found.section.id : null;
  }

  /**
   * What players may see of a scene shown to them: its text to read aloud (of the variant, if it has
   * its own) and its place, never its name, which is the game master's. Null for a scene that is
   * gone or archived.
   */
  async sceneForPlayers(
    campaignId: string,
    sectionAssetId: string,
    variantKey: string | null,
    db: AppDatabase = this.db,
  ): Promise<{ readAloudHtml: string | null; locationAssetId: string | null } | null> {
    const found = (await this.repository.findSectionsByAssetIds(db, [sectionAssetId])).get(sectionAssetId);

    if (!found || found.section.campaignId !== campaignId || found.asset.status === "ARCHIVED") return null;

    const variant = sectionParts(found.section).variants.find((entry) => entry.key === variantKey);
    const text = variant?.readAloud ?? found.section.readAloud;

    return {
      readAloudHtml: text.trim() ? renderSafeMarkdown("MARKDOWN", text) : null,
      locationAssetId: found.section.locationAssetId,
    };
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

  /**
   * The full answer about a storyline: with every scene, the places they play at, the content its
   * conditions name and where the scenes lie on the canvases.
   */
  async toStorylineResponse(found: StorylineWithAsset, db: AppDatabase = this.db): Promise<ResponseStorylineDto> {
    const rows = await this.repository.listSectionsOf(db, [found.storyline.id]);
    const places = rows.flatMap(({ section }) => (section.locationAssetId ? [section.locationAssetId] : []));
    const next = rows.flatMap(({ section }) => (section.nextStorylineAssetId ? [section.nextStorylineAssetId] : []));
    const named = conditionRefs(storylineParts(found.storyline).connections).content.map((check) => check.assetId);

    return toStorylineResponse(
      found,
      rows.map(toStorylineSectionSummary),
      await this.namesOf([...places, ...next, ...named], db),
      await this.positionsOf(db, found.storyline.id),
      await this.predecessorsOf(found, db),
    );
  }

  /** The ends of other storylines (neither archived) whose story goes on in this one. */
  private async predecessorsOf(found: StorylineWithAsset, db: AppDatabase): Promise<StorylinePredecessorDto[]> {
    const ends = (await this.repository.listEndsLeadingInto(db, found.asset.id)).filter(
      (row) => row.section.storylineId !== found.storyline.id,
    );
    const storylines = await this.storylinesByIds(
      ends.map((row) => row.section.storylineId),
      db,
    );

    return ends.flatMap((row) => {
      const storyline = storylines.get(row.section.storylineId);

      return storyline && storyline.asset.status !== "ARCHIVED"
        ? [
            {
              storylineId: storyline.storyline.id,
              storylineAssetId: storyline.asset.id,
              storylineName: storyline.asset.title,
              sectionId: row.section.id,
              sectionAssetId: row.asset.id,
              sectionName: row.asset.title,
              endKind: row.section.endKind,
            },
          ]
        : [];
    });
  }

  /** Where the storyline's scenes lie on each canvas. */
  async positionsOf(db: AppDatabase, storylineId: string): Promise<ResponseStorylinePositionsDto> {
    const result: ResponseStorylinePositionsDto = { BOARD: [], FOCUS: [] };

    for (const row of await this.repository.listPositionsOf(db, storylineId)) {
      result[row.view].push({ sectionId: row.sectionId, x: row.x, y: row.y });
    }

    return result;
  }

  /**
   * The storylines (not archived) whose connections' conditions or whose scenes (not archived) name
   * the flag in an effect, a variant's condition or the entry condition: they keep it from being deleted.
   */
  async storylinesNamingFlag(
    db: AppDatabase,
    campaignId: string,
    flagId: string,
  ): Promise<{ id: string; name: string; assetId: string }[]> {
    const active = await this.repository.listActiveStorylinesOfCampaign(db, campaignId);
    const viaScenes = new Set(
      (
        await this.repository.listSectionsOf(
          db,
          active.map((row) => row.storyline.id),
        )
      )
        .filter(({ section, asset }) => {
          if (asset.status === "ARCHIVED") return false;

          const parts = sectionParts(section);
          const refs = [effectRefs(parts.effects), sectionConditionRefs(parts)];

          return refs.some((named) => named.flags.some((flag) => flag.flagId === flagId));
        })
        .map(({ section }) => section.storylineId),
    );

    return active
      .filter(
        (row) =>
          viaScenes.has(row.storyline.id) ||
          conditionRefs(storylineParts(row.storyline).connections).flags.some((flag) => flag.flagId === flagId),
      )
      .map((row) => ({ id: row.storyline.id, name: row.asset.title, assetId: row.asset.id }));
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
              condition: connection.condition,
              routeKey: connection.routeKey,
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
    await this.audio.assertMusicFields(scope.tx, params.campaignId, {
      playlist: { next: input.playlistAssetId, path: "playlistAssetId" },
    });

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
      routes: input.routes,
      connections: [],
      playlistAssetId: input.playlistAssetId,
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

    if (fields.acts) {
      // Archived scenes of a removed act leave it (active ones keep the removal refused, `ACT_MISSING`).
      const kept = new Set(fields.acts.map((act) => act.key));

      for (const { section, asset: sectionAsset } of await this.repository.listSectionsOf(scope.tx, [storyline.id])) {
        if (sectionAsset.status === "ARCHIVED" && section.actKey !== null && !kept.has(section.actKey)) {
          await scope.change(this.trackedSection, section.id, () => ({ set: { actKey: null } }));
        }
      }
    }

    if (fields.connections) {
      // Only what the conditions name anew must exist: content archived since stays named.
      const named = newRefs(conditionRefs(fields.connections), conditionRefs(storylineParts(storyline).connections));

      await this.assertNamed(scope.tx, storyline.campaignId, named, "The storyline's conditions name content they can't name");
    }

    await this.audio.assertMusicFields(scope.tx, storyline.campaignId, {
      playlist: { next: fields.playlistAssetId, stored: storyline.playlistAssetId, path: "playlistAssetId" },
    });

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

    await this.repository.lockStoryline(scope.tx, storyline.storyline.id, "update");
    assertNotOwnStoryline(input.nextStorylineAssetId, storyline);

    const conditions = mergeRefs(effectRefs(input.effects), sectionConditionRefs(input));

    await this.assertNamed(
      scope.tx,
      params.campaignId,
      { content: [...namedChecks(input), ...conditions.content], flags: conditions.flags },
      "The scene names content it can't name",
    );
    await this.audio.assertMusicFields(scope.tx, params.campaignId, {
      playlist: { next: input.playlistAssetId, path: "playlistAssetId" },
      sounds: { next: input.ambienceAssetIds, path: "ambienceAssetIds", kind: "AMBIENCE" },
    });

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
      effects: input.effects,
      variants: input.variants,
      entryCondition: input.entryCondition,
      repeatable: input.repeatable,
      nextStorylineAssetId: input.nextStorylineAssetId,
      playlistAssetId: input.playlistAssetId,
      ambienceAssetIds: input.ambienceAssetIds,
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

    await this.repository.lockStoryline(scope.tx, section.storylineId, "update");

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived scenes cannot be modified", { assetId: asset.id });
    }

    // Effects and conditions: only what they name anew must exist (content archived since stays named).
    const stored = sectionParts(section);
    const effects = fields.effects ? newRefs(effectRefs(fields.effects), effectRefs(stored.effects)) : { content: [], flags: [] };
    const conditions = newRefs(
      sectionConditionRefs({ variants: fields.variants, entryCondition: fields.entryCondition }),
      sectionConditionRefs(stored),
    );
    const named = mergeRefs(effects, conditions);

    // The place and the steps' content likewise: what the scene named before stays named.
    const namedAnew = newRefs(
      { content: namedChecks({ ...fields, nextStorylineAssetId: undefined }), flags: [] },
      { content: namedChecks({ locationAssetId: section.locationAssetId, steps: stored.steps, variants: stored.variants }), flags: [] },
    ).content;

    if (fields.nextStorylineAssetId && fields.nextStorylineAssetId !== section.nextStorylineAssetId) {
      assertNotOwnStoryline(fields.nextStorylineAssetId, await this.requireStoryline(scope.tx, section.storylineId));
      named.content.push(nextStorylineCheck(fields.nextStorylineAssetId));
    }

    await this.assertNamed(
      scope.tx,
      section.campaignId,
      { content: [...namedAnew, ...named.content], flags: named.flags },
      "The scene names content it can't name",
    );
    await this.audio.assertMusicFields(scope.tx, section.campaignId, {
      playlist: { next: fields.playlistAssetId, stored: section.playlistAssetId, path: "playlistAssetId" },
      sounds: { next: fields.ambienceAssetIds, stored: section.ambienceAssetIds, path: "ambienceAssetIds", kind: "AMBIENCE" },
    });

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
    await this.repository.lockStoryline(scope.tx, params.found.section.storylineId, "update");
    await this.assets.deleteBase(scope, { assetId: params.found.asset.id, expectedVersion: params.expectedAssetVersion });
    await scope.softDelete(this.trackedSection, params.found.section.id);
    await this.repository.deletePositionsOfSection(scope.tx, params.found.section.id);
  }

  /**
   * Stores where scenes of the storyline lie on one canvas (layout only: no history, no versions,
   * the last write wins). The storyline is share-locked, so archiving it waits; an archived storyline
   * is refused (409), scenes of other storylines are 404.
   */
  async savePositions(
    db: AppDatabase,
    input: StorylinePath & { command: SaveStorylinePositionsDto },
  ): Promise<ResponseStorylinePositionsDto> {
    await this.repository.lockStoryline(db, input.storylineId, "share");

    const found = await this.requireCampaignStoryline(db, input);

    if (found.asset.status === "ARCHIVED") {
      throw new ConflictError("Archived storylines cannot be modified", { assetId: found.asset.id });
    }

    const known = new Set((await this.repository.listSectionsOf(db, [found.storyline.id])).map((row) => row.section.id));
    const missing = input.command.positions.map((item) => item.sectionId).filter((id) => !known.has(id));

    if (missing.length > 0) {
      throw new NotFoundError(SECTION_NOT_FOUND, { sectionIds: missing });
    }

    // In one order, so two saves of the same scenes wait for each other instead of deadlocking.
    const rows = [...input.command.positions]
      .sort((a, b) => a.sectionId.localeCompare(b.sectionId))
      .map((item) => ({
        sectionId: item.sectionId,
        campaignId: found.storyline.campaignId,
        view: input.command.view,
        x: item.x,
        y: item.y,
      }));

    await this.repository.upsertPositions(db, rows);

    return this.positionsOf(db, found.storyline.id);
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

  /**
   * Content a scene or condition names (places, persons, encounters, quests, factions) must be active
   * content of the right kind in this campaign; story flags must be flags of the campaign (share-locked
   * until the action ends, so they can't be deleted meanwhile).
   */
  private async assertNamed(db: AppDatabase, campaignId: string, refs: NamedRefs, message: string): Promise<void> {
    const { content, flags } = refs;
    const issues: { path: (string | number)[]; code: string; message: string }[] = [];

    if (content.length > 0) {
      const found = await this.assets.findMany(
        content.map((check) => check.assetId),
        db,
      );

      for (const check of content) {
        const asset = found.get(check.assetId);

        if (!asset || asset.campaignId !== campaignId || !check.types.includes(asset.assetType)) {
          issues.push({ path: check.path, code: "REFERENCE_MISSING", message: "The content doesn't exist" });
        } else if (asset.status === "ARCHIVED") {
          issues.push({ path: check.path, code: "REFERENCE_ARCHIVED", message: "The content is archived" });
        }
      }
    }

    if (flags.length > 0) {
      const existing = await this.campaignState.flagsAmong(
        campaignId,
        flags.map((check) => check.flagId),
        db,
      );

      for (const check of flags.filter((item) => !existing.has(item.flagId))) {
        issues.push({ path: check.path, code: "FLAG_MISSING", message: "The story flag doesn't exist" });
      }
    }

    if (issues.length > 0) {
      throw new ConflictError(message, { issues });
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
    await this.verifySuggestedItems(asset, found, db);
  }

  /**
   * What a scene refers to: the items its effects suggest handing out (`SUGGESTED_ITEM`), so they
   * stay in use and can't be archived meanwhile.
   */
  async listSectionReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = (await this.repository.findSectionsByAssetIds(db, [asset.id])).get(asset.id);

    return found
      ? suggestedItems(sectionParts(found.section).effects).map(({ assetId, path }) => ({
          assetId,
          path: path.map(String),
          kind: "SUGGESTED_ITEM",
        }))
      : [];
  }

  /** The items a scene's effects suggest must be items the campaign may use (its own, or global ones of its ruleset). */
  private async verifySuggestedItems(asset: AssetRow, found: StorylineSectionWithAsset, db: AppDatabase): Promise<void> {
    const items = suggestedItems(sectionParts(found.section).effects);

    if (items.length === 0) return;

    const { missing, issues } = await this.assets.collectReferenceIssues(
      db,
      {
        assetId: asset.id,
        campaignId: asset.campaignId,
      },
      items.map((item) => ({ ...item, assetTypes: ["ITEM"] })),
    );
    const problems = [
      ...missing.map((issue) => ({ ...issue, code: "REFERENCE_MISSING" })),
      ...issues.map((issue) => ({ ...issue, code: "REFERENCE_UNAVAILABLE" })),
    ];

    if (problems.length > 0) {
      throw new ConflictError("The scene suggests items the campaign can't use", { issues: problems });
    }
  }

  /**
   * Whether the storyline's acts, routes and connections fit its scenes: connections join two scenes
   * of the storyline that aren't archived, never start from an end, name only outcomes their first
   * scene has and only a route of the storyline; their conditions name scenes of the storyline that
   * aren't archived and outcomes those have; every active scene lies in an act of the storyline (or
   * none) and its effects name only its own outcomes; at most one active start; a linear storyline has
   * at most one outcome and one way on per scene. Cycles and many ways are fine.
   */
  async verifyGraph(db: AppDatabase, storylineId: string): Promise<void> {
    const storyline = await this.requireStoryline(db, storylineId);

    if (storyline.asset.status === "ARCHIVED") return;

    const { acts, routes, connections } = storylineParts(storyline.storyline);
    const sections = new Map(
      (await this.repository.listSectionsOf(db, [storylineId])).map((row) => [row.section.id, row]),
    );
    const actKeys = new Set(acts.map((act) => act.key));
    const routeKeys = new Set(routes.map((route) => route.key));
    const issues: GraphIssue[] = [];
    const outgoing = new Map<string, number>();

    connections.forEach((connection, index) => {
      const from = sections.get(connection.fromSectionId);
      const to = sections.get(connection.toSectionId);
      const at = { connectionKey: connection.key };

      if (connection.routeKey !== null && !routeKeys.has(connection.routeKey)) {
        issues.push({ path: ["connections", index, "routeKey"], code: "ROUTE_MISSING", message: "The storyline has no such route", ...at });
      }
      if (connection.condition !== null) {
        issues.push(
          ...conditionIssues(connection.condition, ["connections", index, "condition"], sections).map((issue) => ({ ...issue, ...at })),
        );
      }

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

      for (const [end, side] of [
        [from, "fromSectionId"],
        [to, "toSectionId"],
      ] as const) {
        if (end?.section.kind === "SIDE") {
          issues.push({
            path: ["connections", index, side],
            code: "CONNECTION_SIDE",
            message: "Side scenes lie on no way",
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
      const parts = sectionParts(section);

      for (const issue of effectOutcomeIssues(parts)) {
        issues.push({ ...issue, code: "EFFECT_OUTCOME_MISSING", sectionId: section.id });
      }
      for (const { condition, path } of sectionConditions(parts)) {
        issues.push(...conditionIssues(condition, path, sections).map((issue) => ({ ...issue, sectionId: issue.sectionId ?? section.id })));
      }
    }

    const starts = active.filter(({ section }) => section.kind === "START");

    if (starts.length > 1) {
      for (const { section } of starts.slice(1)) {
        issues.push({ path: ["kind"], code: "START_TWICE", message: "A storyline starts at one scene", sectionId: section.id });
      }
    }

    if (storyline.storyline.structure === "LINEAR") {
      // Side scenes lie beside the line.
      for (const { section } of active.filter((row) => row.section.kind !== "END" && row.section.kind !== "SIDE")) {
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
   * A scene leaves (archived or deleted) only while no connection of its storyline touches it or names
   * it in its condition and no other scene's variant or entry condition names it (`sectionIds`;
   * deleting counts archived scenes too); archiving the storyline takes its scenes along, which is
   * fine. Refuses with `details.reason` `sectionConnected` and the keys of the connections.
   */
  async assertSectionUnconnected(asset: AssetRow, db: AppDatabase, options: { whileStorylineActive: boolean }): Promise<void> {
    if (asset.assetType !== "STORYLINE_SECTION") return;

    const found = (await this.repository.findSectionsByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) return;

    const storyline = await this.requireStoryline(db, found.section.storylineId);

    if (options.whileStorylineActive && storyline.asset.status === "ARCHIVED") return;

    const keys = storylineParts(storyline.storyline)
      .connections.filter(
        (connection) =>
          connection.fromSectionId === found.section.id ||
          connection.toSectionId === found.section.id ||
          conditionNamesSection(connection.condition, found.section.id),
      )
      .map((connection) => connection.key);
    // Deleting counts archived scenes too: they could never come back naming a scene that is gone.
    const namingScenes = (await this.repository.listSectionsOf(db, [storyline.storyline.id]))
      .filter(
        ({ section, asset: other }) =>
          section.id !== found.section.id &&
          (other.status !== "ARCHIVED" || !options.whileStorylineActive) &&
          sectionConditions(sectionParts(section)).some(({ condition }) => conditionNamesSection(condition, found.section.id)),
      )
      .map(({ section }) => section.id);

    if (keys.length > 0 || namingScenes.length > 0) {
      throw new ConflictError("Connections of the storyline still lead to or from the scene", {
        reason: "sectionConnected",
        connectionKeys: keys,
        sectionIds: namingScenes,
      });
    }
  }
}

/** Whether a scene's row changed in nothing but its act (and the bookkeeping of every change). */
function onlyActLeft(current: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const bookkeeping = new Set(["actKey", "version", "updatedAt", "updatedBy"]);

  return Object.keys(next).every((key) => bookkeeping.has(key) || JSON.stringify(next[key]) === JSON.stringify(current[key]));
}

/** The fields of a command that belong to the module's own row (not the asset's), as sent. */
function ownFields(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS)));
}

/**
 * Ids of everything a scene names: its place, the places, persons and encounters of its steps, the
 * quests, factions, persons, places and items of its effects.
 */
function namedIdsOf(section: StorylineSectionWithAsset["section"]): string[] {
  const parts = sectionParts(section);
  const steps = [...parts.steps, ...parts.variants.flatMap((variant) => variant.steps ?? [])];

  return [
    section.locationAssetId,
    section.nextStorylineAssetId,
    ...steps.flatMap((step) => [step.locationAssetId, step.npcAssetId, step.encounterAssetId]),
    ...effectRefs(parts.effects).content.map((check) => check.assetId),
    ...sectionConditionRefs(parts).content.map((check) => check.assetId),
    ...suggestedItems(parts.effects).map((item) => item.assetId),
  ].flatMap((id) => (id ? [id] : []));
}

/** What the conditions of connections name: quests, factions, persons, places and story flags. */
function conditionRefs(connections: readonly ConnectionLike[]): NamedRefs {
  const refs: NamedRefs = { content: [], flags: [] };

  connections.forEach((connection, index) => {
    if (connection.condition !== null) {
      addConditionRefs(refs, connection.condition, ["connections", index, "condition"]);
    }
  });

  return refs;
}

/** What one condition names (quests, factions, persons, places, story flags), added to `refs`. */
function addConditionRefs(refs: NamedRefs, root: StorylineCondition, at: (string | number)[]): void {
  for (const { condition, path } of conditionLeaves(root, at)) {
    if (condition.type === "FLAG") {
      refs.flags.push({ flagId: condition.flagId, path: [...path, "flagId"] });
    } else if (condition.type === "QUEST_STATE") {
      refs.content.push({ assetId: condition.questAssetId, path: [...path, "questAssetId"], types: ["QUEST"] });
    } else if (condition.type === "REPUTATION_TIER") {
      refs.content.push({ assetId: condition.subjectAssetId, path: [...path, "subjectAssetId"], types: REPUTATION_SUBJECTS });
    }
  }
}

/** The conditions of a scene with their paths: each variant's and a side scene's entry condition (only what is given). */
function sectionConditions(input: {
  variants?: readonly StorylineVariantDto[] | undefined;
  entryCondition?: StorylineCondition | null | undefined;
}): { condition: StorylineCondition; path: (string | number)[] }[] {
  return [
    ...(input.variants ?? []).flatMap((variant, index) =>
      variant.condition ? [{ condition: variant.condition, path: ["variants", index, "condition"] }] : [],
    ),
    ...(input.entryCondition ? [{ condition: input.entryCondition, path: ["entryCondition"] }] : []),
  ];
}

/** What a scene's conditions name. */
function sectionConditionRefs(input: Parameters<typeof sectionConditions>[0]): NamedRefs {
  const refs: NamedRefs = { content: [], flags: [] };

  for (const { condition, path } of sectionConditions(input)) {
    addConditionRefs(refs, condition, path);
  }

  return refs;
}

function mergeRefs(...all: NamedRefs[]): NamedRefs {
  return { content: all.flatMap((refs) => refs.content), flags: all.flatMap((refs) => refs.flags) };
}

/** The storyline an end leads into must be a storyline of the campaign that isn't archived. */
function nextStorylineCheck(assetId: string): NamedCheck {
  return { assetId, path: ["nextStorylineAssetId"], types: ["STORYLINE"] };
}

/** An end leads into another storyline, never its own. */
function assertNotOwnStoryline(assetId: string | null | undefined, storyline: StorylineWithAsset): void {
  if (assetId && assetId === storyline.asset.id) {
    throw new ConflictError("The scene names content it can't name", {
      issues: [{ path: ["nextStorylineAssetId"], code: "NEXT_STORYLINE_SELF", message: "An end leads into another storyline" }],
    });
  }
}

/** What a scene's effects name besides items (those are references, checked at the end of the action). */
function effectRefs(effects: readonly StorylineEffectDto[]): NamedRefs {
  const refs: NamedRefs = { content: [], flags: [] };

  effects.forEach((effect, index) => {
    if (effect.type === "FLAG") {
      refs.flags.push({ flagId: effect.flagId, path: ["effects", index, "flagId"] });
    } else if (effect.type === "QUEST_STATE") {
      refs.content.push({ assetId: effect.questAssetId, path: ["effects", index, "questAssetId"], types: ["QUEST"] });
    } else if (effect.type === "REPUTATION") {
      refs.content.push({ assetId: effect.subjectAssetId, path: ["effects", index, "subjectAssetId"], types: REPUTATION_SUBJECTS });
    }
  });

  return refs;
}

/** The items a scene's effects suggest handing out. */
function suggestedItems(effects: readonly StorylineEffectDto[]): { assetId: string; path: (string | number)[] }[] {
  return effects.flatMap((effect, index) =>
    effect.type === "ITEM" ? [{ assetId: effect.itemAssetId, path: ["effects", index, "itemAssetId"] }] : [],
  );
}

/** What `sent` names that `stored` didn't (by kind and id), so content archived since stays named. */
function newRefs(sent: NamedRefs, stored: NamedRefs): NamedRefs {
  const content = new Set(stored.content.map((check) => `${check.types.join("|")}:${check.assetId}`));
  const flags = new Set(stored.flags.map((check) => check.flagId));

  return {
    content: sent.content.filter((check) => !content.has(`${check.types.join("|")}:${check.assetId}`)),
    flags: sent.flags.filter((check) => !flags.has(check.flagId)),
  };
}

/** Whether a condition names the scene (played, or ended with an outcome). */
function conditionNamesSection(condition: StorylineCondition | null, sectionId: string): boolean {
  return (
    condition !== null &&
    conditionLeaves(condition).some(
      ({ condition: leaf }) => (leaf.type === "OUTCOME" || leaf.type === "SECTION_PLAYED") && leaf.sectionId === sectionId,
    )
  );
}

/**
 * Scenes a condition names must be scenes of the storyline that aren't archived, and an outcome
 * condition may only name outcomes that scene has.
 */
function conditionIssues(
  condition: StorylineCondition,
  at: (string | number)[],
  sections: ReadonlyMap<string, StorylineSectionWithAsset>,
): GraphIssue[] {
  return conditionLeaves(condition, at).flatMap(({ condition: leaf, path }): GraphIssue[] => {
    if (leaf.type !== "OUTCOME" && leaf.type !== "SECTION_PLAYED") return [];

    const scene = sections.get(leaf.sectionId);

    if (!scene) {
      return [{ path: [...path, "sectionId"], code: "CONDITION_SECTION_MISSING", message: "The scene doesn't exist" }];
    }
    if (scene.asset.status === "ARCHIVED") {
      return [
        {
          path: [...path, "sectionId"],
          code: "CONDITION_SECTION_ARCHIVED",
          message: "The scene is archived",
          sectionId: scene.section.id,
        },
      ];
    }
    if (leaf.type !== "OUTCOME") return [];

    const outcomes = new Set(sectionParts(scene.section).outcomes.map((outcome) => outcome.key));

    return leaf.outcomeKeys
      .filter((key) => !outcomes.has(key))
      .map((outcomeKey) => ({
        path: [...path, "outcomeKeys"],
        code: "OUTCOME_MISSING",
        message: "The scene has no such outcome",
        sectionId: scene.section.id,
        outcomeKey,
      }));
  });
}

/** The named content of a create or update command that must exist (only fields it sends). */
type StepRefs = { locationAssetId: string | null; npcAssetId: string | null; encounterAssetId: string | null };

function namedChecks(input: {
  locationAssetId?: string | null | undefined;
  steps?: StepRefs[] | undefined;
  variants?: { steps: StepRefs[] | null }[] | undefined;
  /** Only on create: on update it is checked only when it changes. */
  nextStorylineAssetId?: string | null | undefined;
}): NamedCheck[] {
  const checks: NamedCheck[] = [];

  if (input.locationAssetId) {
    checks.push({ assetId: input.locationAssetId, path: ["locationAssetId"], types: ["LOCATION"] });
  }
  if (input.nextStorylineAssetId) {
    checks.push(nextStorylineCheck(input.nextStorylineAssetId));
  }

  const stepChecks = (steps: StepRefs[], at: (string | number)[]) =>
    steps.forEach((step, index) => {
      if (step.locationAssetId) {
        checks.push({ assetId: step.locationAssetId, path: [...at, index, "locationAssetId"], types: ["LOCATION"] });
      }
      if (step.npcAssetId) {
        checks.push({ assetId: step.npcAssetId, path: [...at, index, "npcAssetId"], types: ["NPC"] });
      }
      if (step.encounterAssetId) {
        checks.push({ assetId: step.encounterAssetId, path: [...at, index, "encounterAssetId"], types: ["ENCOUNTER"] });
      }
    });

  stepChecks(input.steps ?? [], ["steps"]);
  (input.variants ?? []).forEach((variant, index) => stepChecks(variant.steps ?? [], ["variants", index, "steps"]));

  return checks;
}
