import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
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
import type { CreateLocationDto } from "#src/modules/locations/domain/dto/CreateLocationDto";
import {
  type LocationSurroundings,
  type LocationWayDto,
  type ResponseLocationFullDto,
  type ResponseLocationPlayerDto,
  toLocationFullResponse,
  toLocationPlayerResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationDto";
import type { UpdateLocationDto } from "#src/modules/locations/domain/dto/UpdateLocationDto";
import { canCircle, fitsIn, LOCATION_TYPE_LEVELS } from "#src/modules/locations/domain/LocationRules";
import type {
  LocationNode,
  LocationRow,
  LocationsRepository,
  LocationWithAsset,
} from "#src/modules/locations/domain/repository/LocationsRepository";
import { createTrackedLocation, type TrackedLocation } from "#src/modules/locations/history/TrackedLocation";

const NOT_FOUND = "Location not found";

/** Fields of the asset that locations show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/** DTO names of the location row's fields that are named differently in the table. */
const ROW_FIELDS: Record<string, string> = { type: "locationType" };
const ROW_FIELD_NAMES: Record<string, string> = { locationType: "type", secretRevealedAt: "secretRevealed" };

/** The types of locations for the shared write use cases (`CreateContentUseCase` …). */
export type LocationContent = {
  path: { campaignId: string; locationId: string };
  found: LocationWithAsset;
  record: LocationWithAsset;
  create: CreateLocationDto;
  update: UpdateLocationDto;
};

/**
 * The places of a campaign: worlds, regions, cities … down to rooms, each an asset of type
 * `LOCATION` (`STORY` content: players learn of a place through a content share). The asset holds
 * name, summary and status, the location row where it lies, its accessibility, texts and ways.
 */
export class LocationsService {
  public readonly trackedLocation: TrackedLocation;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<LocationContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: LocationsRepository,
    public readonly assets: PublicService<AssetsService>,
    campaignAccess: CampaignAccessPort,
    private readonly audio: AudioModuleDependencies["service"],
  ) {
    this.trackedLocation = createTrackedLocation({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived locations cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<LocationContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignLocation(db, path),
      create: (scope, owner, command) => this.createLocation(scope, owner, command),
      update: (scope, change) => this.updateLocation(scope, change),
      reload: (db, found) => this.requireLocation(db, found.location.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** The kind of each place among the assets (other assets are left out), for other modules. */
  async typesOf(assetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, LocationRow["locationType"]>> {
    const found = await this.repository.findByAssetIds(db, assetIds);

    return new Map([...found].map(([assetId, { location }]) => [assetId, location.locationType]));
  }

  /**
   * A place and the places it lies in, from the place itself upwards (asset id, kind, status);
   * empty for an unknown place.
   */
  async placesAbove(
    campaignId: string,
    assetId: string,
    db: AppDatabase = this.db,
  ): Promise<Array<{ assetId: string; type: LocationRow["locationType"]; status: string }>> {
    const nodes = await this.repository.listNodes(db, campaignId);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const chain: Array<{ assetId: string; type: LocationRow["locationType"]; status: string }> = [];
    let node = nodes.find((candidate) => candidate.assetId === assetId);

    // Levels only fall upwards, so the walk ends; the bound guards against stored nonsense.
    while (node && chain.length < 10) {
      chain.push({ assetId: node.assetId, type: node.type, status: node.status });
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }

    return chain;
  }

  async requireLocation(db: AppDatabase, locationId: string): Promise<LocationWithAsset> {
    const found = await this.repository.findById(db, locationId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A place of the campaign; those of other campaigns are 404. */
  async requireCampaignLocation(
    db: AppDatabase,
    path: { campaignId: string; locationId: string },
  ): Promise<LocationWithAsset> {
    const found = await this.requireLocation(db, path.locationId);

    if (found.location.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A place of the campaign the viewer reads: all for the full view, shared active ones for players. */
  async requireReadableLocation(
    access: ContentAccess,
    path: { campaignId: string; locationId: string },
    db: AppDatabase = this.db,
  ): Promise<LocationWithAsset> {
    const found = await this.requireCampaignLocation(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND);

    return found;
  }

  /** The places the viewer reads (`archived`: the archived ones instead), by name. */
  async list(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; assetId?: string | undefined },
    db: AppDatabase = this.db,
  ): Promise<LocationWithAsset[]> {
    return this.repository.list(db, {
      campaignId: input.campaignId,
      assetId: input.assetId,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }),
    });
  }

  /** Every place of the campaign by id, for paths and parents. */
  async nodesOf(campaignId: string, db: AppDatabase = this.db): Promise<Map<string, LocationNode>> {
    return new Map((await this.repository.listNodes(db, campaignId)).map((node) => [node.id, node]));
  }

  /**
   * The place's path and ways for its reader. Players see only places they read: the path skips the
   * others (its last entry is the nearest place above that they read), ways to them are left out.
   */
  async surroundingsOf(
    access: ContentAccess,
    found: LocationWithAsset,
    db: AppDatabase = this.db,
  ): Promise<LocationSurroundings> {
    const nodes = await this.nodesOf(found.location.campaignId, db);

    return this.surroundings(found, nodes, await this.readableIdsOf(access, nodes, db), db);
  }

  /**
   * The full view of a place, for the answers of writes (only GMs, editors and administrators
   * write): every place counts, in the action's transaction.
   */
  async toFullResponse(found: LocationWithAsset, db: AppDatabase): Promise<ResponseLocationFullDto> {
    const nodes = await this.nodesOf(found.location.campaignId, db);

    return toLocationFullResponse(found, await this.surroundings(found, nodes, () => true, db));
  }

  private async surroundings(
    found: LocationWithAsset,
    nodes: ReadonlyMap<string, LocationNode>,
    readable: (node: LocationNode) => boolean,
    db: AppDatabase,
  ): Promise<LocationSurroundings> {
    const reads = (node: LocationNode | undefined): node is LocationNode => node !== undefined && readable(node);
    const path = ancestorsOf(found.location.parentId, nodes).filter(reads);
    const ways: LocationWayDto[] = [];

    for (const { targetId, ...connection } of found.location.connections) {
      const place = nodes.get(targetId);

      if (reads(place)) {
        ways.push({ ...connection, direction: "OUT", place: refOf(place) });
      }
    }

    for (const other of await this.repository.listConnectedTo(db, found.location.campaignId, found.location.id)) {
      const place = nodes.get(other.location.id);
      const connection = other.location.connections.find((item) => item.targetId === found.location.id);

      if (connection && reads(place)) {
        ways.push({
          key: connection.key,
          kind: connection.kind,
          travelMinutes: connection.travelMinutes,
          travelMode: connection.travelMode,
          danger: connection.danger,
          bidirectional: connection.bidirectional,
          note: connection.note,
          direction: "IN",
          place: refOf(place),
        });
      }
    }

    return { path, ways };
  }

  /**
   * For each place a player reads, the nearest place above it they read (null when none), so the
   * tree they see hangs together without the places they don't know.
   */
  async readableParents(
    campaignId: string,
    readableIds: ReadonlySet<string>,
    db: AppDatabase = this.db,
  ): Promise<Map<string, string | null>> {
    const nodes = await this.nodesOf(campaignId, db);

    return new Map(
      [...readableIds].map((id) => {
        const above = ancestorsOf(nodes.get(id)?.parentId ?? null, nodes).filter((node) => readableIds.has(node.id));

        return [id, above.at(-1)?.id ?? null];
      }),
    );
  }

  /**
   * The player view of a place, for shares and the editors' preview of them
   * (`ContentPlayerView.load`). Path, parent and ways name only active places every reader was
   * given (shared with them, or released otherwise); without readers, none.
   */
  async loadPlayerView(
    input: { campaignId: string; assetId: string; readerIds: readonly string[] },
    db: AppDatabase,
  ): Promise<ResponseLocationPlayerDto | null> {
    const found = (await this.repository.findByAssetIds(db, [input.assetId])).get(input.assetId);

    if (!found || found.location.campaignId !== input.campaignId) {
      return null;
    }

    const nodes = await this.nodesOf(input.campaignId, db);
    const visible = await this.visibleToAll(input.campaignId, input.readerIds, db);
    const readable = (node: LocationNode) => node.status === "ACTIVE" && visible.has(node.assetId);

    return toLocationPlayerResponse(found, await this.surroundings(found, nodes, readable, db));
  }

  /** Asset ids the visibility providers grant each of these readers. */
  private async visibleToAll(campaignId: string, readerIds: readonly string[], db: AppDatabase): Promise<Set<string>> {
    const perReader = await Promise.all(
      readerIds.map(async (actorId) => new Set(await this.assets.listVisibleAssetIds({ campaignId, actorId }, db))),
    );
    const [first, ...others] = perReader;

    return new Set([...(first ?? [])].filter((assetId) => others.every((ids) => ids.has(assetId))));
  }

  /** Edit routes for asset-links, for all places of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map(
      [...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/locations/${id}`]),
    );
  }

  /** The ids of the places of the campaign the viewer reads. */
  /**
   * The places the viewer reads where they really lie: at the top or inside a place the viewer reads
   * too. A place below a hidden one hangs below a place further up for the viewer, so where it was
   * put on its own parent's map or beside its own siblings means nothing there.
   */
  async placesInReadableParents(access: ContentAccess, campaignId: string, db: AppDatabase = this.db): Promise<Set<string>> {
    const nodes = await this.nodesOf(campaignId, db);
    const reads = await this.readableIdsOf(access, nodes, db);
    const parentReadable = (node: LocationNode) => {
      if (node.parentId === null) return true;
      const parent = nodes.get(node.parentId);
      return parent !== undefined && reads(parent);
    };

    return new Set([...nodes.values()].filter((node) => reads(node) && parentReadable(node)).map((node) => node.id));
  }

  private async readableIdsOf(
    access: ContentAccess,
    nodes: ReadonlyMap<string, LocationNode>,
    db: AppDatabase,
  ): Promise<(node: LocationNode) => boolean> {
    if (access.isFullView) {
      return () => true;
    }

    const rows = await this.assets.findMany([...nodes.values()].map((node) => node.assetId), db);
    const readable = await access.readableIds("MANAGE", [...rows.values()]);

    return (node) => readable.has(node.assetId);
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** Asset and location in the transaction of the action; any failure undoes both. */
  async createLocation(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateLocationDto,
  ): Promise<LocationWithAsset> {
    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "LOCATION",
        title: input.name,
        // Names may repeat (two taverns called "Zum Kupferkrug").
        slug: slugify(input.name, { unique: true, fallback: "location" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );
    await this.assertParentExists(scope.tx, params.campaignId, input.parentId ?? null);
    await this.audio.assertMusicFields(scope.tx, params.campaignId, {
      sounds: { next: input.ambienceAssetIds, path: "ambienceAssetIds", kind: "AMBIENCE" },
    });

    const created = await scope.create(this.trackedLocation, {
      campaignId: params.campaignId,
      assetId: asset.id,
      parentId: input.parentId ?? null,
      locationType: input.type,
      accessibility: input.accessibility,
      accessCondition: input.accessCondition ?? null,
      epithet: input.epithet ?? null,
      condition: input.condition,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      secret: input.secret ?? null,
      connections: input.connections,
      ambienceAssetIds: input.ambienceAssetIds,
    });

    return this.requireLocation(scope.tx, created.id);
  }

  /**
   * Asset fields first, then the location. `merged` names the fields of both that kept a newer value
   * from somebody else. Where it lies and its ways are checked at the end of the action.
   */
  async updateLocation(
    scope: ActionScope,
    params: { found: LocationWithAsset; actorId: string; command: UpdateLocationDto },
  ): Promise<{ record: LocationWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, secretRevealed, ...fields } = params.command;
    const { location, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived locations cannot be modified", { assetId: asset.id });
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
      Object.entries(fields)
        .filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS))
        .map(([key, value]) => [ROW_FIELDS[key] ?? key, value]),
    );

    if (secretRevealed !== undefined) {
      // Revealing again keeps the time of the first reveal. Changing the text of a revealed secret
      // keeps it revealed: the players read the new text at once.
      set.secretRevealedAt = secretRevealed ? (location.secretRevealedAt ?? new Date()) : null;
    } else if (set.secret === null) {
      // Without a secret there is nothing revealed.
      set.secretRevealedAt = null;
    }

    if (set.accessibility === "OPEN" && set.accessCondition === undefined) {
      // An open place has no condition of entry.
      set.accessCondition = null;
    }

    if (set.parentId !== undefined) {
      await this.assertParentExists(scope.tx, location.campaignId, set.parentId as string | null);
    }

    await this.audio.assertMusicFields(scope.tx, location.campaignId, {
      sounds: { next: fields.ambienceAssetIds, stored: location.ambienceAssetIds, path: "ambienceAssetIds", kind: "AMBIENCE" },
    });

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedLocation, location.id, async (current) => {
        let completed = await withBaseGroup(
          scope,
          this.trackedLocation,
          current,
          ["accessibility", "accessCondition"],
          set,
          expectedVersion,
        );
        completed = await withBaseGroup(
          scope,
          this.trackedLocation,
          current,
          ["secret", "secretRevealedAt"],
          completed,
          expectedVersion,
        );

        return { set: completed, baseVersion: expectedVersion };
      });

      merged.push(...result.merged.map((field) => ROW_FIELD_NAMES[field] ?? field));
      if (location.secretRevealedAt === null && result.row.secretRevealedAt !== null) {
        // The chronicle: the players who read the location learn its secret now.
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.secretRevealed,
            location.campaignId,
            { kind: "LOCATION", code: "content.secretRevealed", params: { assetType: asset.assetType }, subjectAssetId: asset.id, visibility: "PLAYERS" },
            { locationId: location.id },
          ),
        );
      }
    }

    return { record: await this.requireLocation(scope.tx, location.id), merged };
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /**
   * What a place refers to: the place it lies in (`PARENT`, dependent: a change of the parent's
   * kind checks its children again, and an active child keeps the parent from being archived).
   * Ways are no references, so archiving a place at the other end of one stays possible.
   */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found?.location.parentId) {
      return [];
    }

    const parent = await this.repository.findById(db, found.location.parentId);

    return parent ? [{ assetId: parent.asset.id, path: ["parentId"], kind: "PARENT", dependent: true }] : [];
  }

  /**
   * The check of a place at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its parent is a place of the same campaign, not archived and of
   * a higher level, and its ways lead to places of the campaign. The parent's asset and row stay
   * share-locked until the action commits, so it can't be archived or change its kind meanwhile.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) {
      return;
    }

    const { location } = found;

    if (location.parentId) {
      await this.assertFitsInParent(location, db);
    }

    const targets = await this.repository.findByIds(
      db,
      location.connections.map((connection) => connection.targetId),
    );
    const missing = location.connections.filter(
      (connection) => targets.get(connection.targetId)?.location.campaignId !== location.campaignId,
    );

    if (missing.length > 0) {
      throw new ConflictError("A connection leads to a place that doesn't exist", {
        issues: missing.map((connection) => ({
          path: ["connections", location.connections.indexOf(connection), "targetId"],
          message: "Location not found",
        })),
      });
    }
  }

  /**
   * Before writing: the parent's foreign key would refuse a place that doesn't exist without saying
   * which field, so this names it like the end-of-action check does. Everything else about the
   * parent is checked there (`assertFitsInParent`).
   */
  private async assertParentExists(db: AppDatabase, campaignId: string, parentId: string | null): Promise<void> {
    if (parentId === null) {
      return;
    }

    const parent = await this.repository.findById(db, parentId);

    if (!parent || parent.location.campaignId !== campaignId) {
      throw parentIssue("PARENT_MISSING", "The place it lies in doesn't exist");
    }
  }

  private async assertFitsInParent(location: LocationRow, db: AppDatabase): Promise<void> {
    const unlocked = await this.repository.findById(db, location.parentId as string);

    if (unlocked) {
      // The asset holds the status, the row the kind: both stay as checked until the action commits.
      await this.assets.lockForUse([unlocked.asset.id], db);
      await this.repository.lockShared(db, unlocked.location.id);
    }

    const parent = unlocked ? await this.repository.findById(db, unlocked.location.id) : null;

    if (!parent || parent.location.campaignId !== location.campaignId) {
      throw parentIssue("PARENT_MISSING", "The place it lies in doesn't exist");
    }

    if (parent.asset.status === "ARCHIVED") {
      throw parentIssue("PARENT_ARCHIVED", "Archived places hold no places");
    }

    if (!fitsIn(location.locationType, parent.location.locationType)) {
      throw parentIssue(
        "PARENT_LEVEL",
        `A place of level ${LOCATION_TYPE_LEVELS[location.locationType]} can't lie in one of level ${
          LOCATION_TYPE_LEVELS[parent.location.locationType]
        }`,
      );
    }

    await this.assertNotInsideItself(location, parent.location, db);
  }

  /**
   * Walks up from the parent as long as the kinds could lead back to the place, each step locked, so
   * two places moved into each other at the same time can't both commit.
   */
  private async assertNotInsideItself(location: LocationRow, parent: LocationRow, db: AppDatabase): Promise<void> {
    const seen = new Set<string>();
    let current: LocationRow | undefined = canCircle(location.locationType) ? parent : undefined;

    while (current && canCircle(current.locationType) && !seen.has(current.id)) {
      if (current.id === location.id) {
        throw parentIssue("PARENT_CIRCLE", "A place can't lie in itself or in a place inside it");
      }
      seen.add(current.id);
      if (!current.parentId) return;
      await this.repository.lockShared(db, current.parentId);
      current = (await this.repository.findById(db, current.parentId))?.location;
    }
  }
}

/** Deeper than any hierarchy people build; only guards against a circle in broken data. */
const MAX_DEPTH = 100;

function parentIssue(code: string, message: string): ConflictError {
  return new ConflictError(message, { issues: [{ path: ["parentId"], code, message }] });
}

/** The places above the one with this parent, from the top down; stops at a missing one. */
function ancestorsOf(parentId: string | null, nodes: ReadonlyMap<string, LocationNode>): LocationNode[] {
  const path: LocationNode[] = [];
  let current = parentId ? nodes.get(parentId) : undefined;

  while (current && path.length < MAX_DEPTH) {
    path.unshift(current);
    current = current.parentId ? nodes.get(current.parentId) : undefined;
  }

  return path;
}

function refOf(node: LocationNode) {
  return { id: node.id, assetId: node.assetId, name: node.name, type: node.type };
}
