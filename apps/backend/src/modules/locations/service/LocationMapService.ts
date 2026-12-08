import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { campaignRoleOf } from "#core/content/viewer";
import { lockForKey } from "#core/db/advisoryLock";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { LocationMapView } from "#src/modules/locations/domain/dto/BaseLocationMapDto";
import type { CreateLocationMarkerDto } from "#src/modules/locations/domain/dto/CreateLocationMarkerDto";
import {
  type ResponseLocationMarkerDto,
  toLocationMarkerFullResponse,
  toLocationMarkerPlayerResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import type { SaveLocationPositionsDto } from "#src/modules/locations/domain/dto/SaveLocationPositionsDto";
import type { UpdateLocationMarkerDto } from "#src/modules/locations/domain/dto/UpdateLocationMarkerDto";
import type {
  LocationMapRepository,
  LocationMarkerRow,
  LocationPositionRow,
} from "#src/modules/locations/domain/repository/LocationMapRepository";
import type { LocationWithAsset } from "#src/modules/locations/domain/repository/LocationsRepository";
import {
  createTrackedLocationMarker,
  createTrackedLocationPosition,
  type TrackedLocationMarker,
  type TrackedLocationPosition,
} from "#src/modules/locations/history/TrackedLocationMap";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";

const MARKER_NOT_FOUND = "Marker not found";

/**
 * Where places are drawn and what is marked on their pictures: a place's position in each view
 * (`ATLAS`: on the map of the place it lies in; `BOARD`: on the board of the places beside it) and
 * the numbered markers on its own picture. Both are rows of their own with a version, so moving a
 * pin never conflicts with somebody changing the place; their history hangs off the place's asset.
 * Readers see positions and markers only of places they read; players only markers shown with the
 * place, and a marker's content only when they read it too.
 */
export class LocationMapService {
  public readonly trackedPosition: TrackedLocationPosition;
  public readonly trackedMarker: TrackedLocationMarker;

  constructor(
    private readonly repository: LocationMapRepository,
    private readonly locations: LocationsService,
    private readonly assets: PublicService<AssetsService>,
    campaignAccess: CampaignAccessPort,
  ) {
    const deps = {
      resolveRole: async (campaignId: string, actorId: string, tx: AppDatabase) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertPlaceChangeable: async (assetId: string, tx: AppDatabase) => {
        const asset = await assets.requireAsset(tx, assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived locations cannot be modified", { assetId });
        }
      },
    };
    this.trackedPosition = createTrackedLocationPosition(deps);
    this.trackedMarker = createTrackedLocationMarker(deps);
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** The positions of one view, of the places the viewer reads. */
  async listPositions(
    access: ContentAccess,
    input: { campaignId: string; view: LocationMapView },
    db: AppDatabase = this.locations.db,
  ): Promise<LocationPositionRow[]> {
    const rows = await this.repository.listPositions(db, input.campaignId, input.view);

    if (access.isFullView) {
      return rows;
    }

    const shown = await this.locations.placesInReadableParents(access, input.campaignId, db);

    return rows.filter((row) => shown.has(row.locationId));
  }

  /** The markers of a place the viewer reads, in the viewer's view. */
  async listMarkers(
    access: ContentAccess,
    place: LocationWithAsset,
    db: AppDatabase = this.locations.db,
  ): Promise<ResponseLocationMarkerDto[]> {
    const rows = await this.repository.listMarkers(db, place.location.id);

    if (access.isFullView) {
      return rows.map(toLocationMarkerFullResponse);
    }

    const shown = rows.filter((row) => row.visibility === "WITH_LOCATION");
    const readable = await this.readableTargets(access, shown, db);

    return shown.map((row) => toLocationMarkerPlayerResponse(row, readable.has(row.targetAssetId ?? "")));
  }

  private async readableTargets(
    access: ContentAccess,
    rows: readonly LocationMarkerRow[],
    db: AppDatabase,
  ): Promise<Set<string>> {
    const targetIds = [...new Set(rows.flatMap((row) => (row.targetAssetId ? [row.targetAssetId] : [])))];
    const targets = await this.assets.findMany(targetIds, db);

    return access.readableIds("READ", [...targets.values()], db);
  }

  /**
   * Before a marker names some content: it must exist and the writer must read it (outside the
   * transaction, see `MutationUseCase.prepare`). 404 for anything else, like a link.
   */
  async assertTargetReadable(access: ContentAccess, targetAssetId: string | null | undefined): Promise<void> {
    if (!targetAssetId) {
      return;
    }

    const target = (await this.assets.findMany([targetAssetId])).get(targetAssetId);

    await access.require("READ", target ?? null, "Content not found");
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /**
   * Puts places on a view, moves them or takes them off it, all in one action. Each place must be
   * one of the campaign and not archived; a position somebody else changed since the version the
   * client names is a conflict (412) for the whole batch.
   */
  async savePositions(
    scope: ActionScope,
    campaignId: string,
    command: SaveLocationPositionsDto,
  ): Promise<LocationPositionRow[]> {
    const ids = command.positions.map((item) => item.locationId);
    const places = await this.locations.repository.findByIds(scope.tx, ids);
    const missing = ids.filter((id) => places.get(id)?.location.campaignId !== campaignId);

    if (missing.length > 0) {
      throw new NotFoundError("Location not found", { locationIds: missing });
    }

    for (const place of places.values()) {
      assertNotArchived(place);
    }

    // Two batches putting the same place on the view at once would both create its row.
    for (const id of [...ids].sort()) {
      await lockForKey(scope.tx, `location-position:${id}:${command.view}`);
    }

    const existing = await this.repository.findPositions(scope.tx, command.view, ids);
    const saved: LocationPositionRow[] = [];

    for (const item of command.positions) {
      const place = places.get(item.locationId) as LocationWithAsset;
      const row = existing.get(item.locationId);
      const point = item.position ?? { x: null, y: null };

      if (!row) {
        if (item.expectedVersion !== null) {
          throw new VersionConflictError("The place has no position in this view", { locationId: item.locationId });
        }

        if (item.position) {
          saved.push(
            await scope.create(this.trackedPosition, {
              campaignId,
              locationId: place.location.id,
              assetId: place.asset.id,
              view: command.view,
              ...item.position,
            }),
          );
        }

        continue;
      }

      if (item.expectedVersion === null) {
        throw new VersionConflictError("Somebody else put the place on this view meanwhile", {
          locationId: item.locationId,
        });
      }

      const result = await scope.change(this.trackedPosition, row.id, () => ({
        set: point,
        baseVersion: item.expectedVersion as number,
      }));
      saved.push(result.row);
    }

    return saved;
  }

  async requireMarker(db: AppDatabase, place: LocationWithAsset, markerId: string): Promise<LocationMarkerRow> {
    const marker = await this.repository.findMarker(db, markerId);

    if (!marker || marker.locationId !== place.location.id) {
      throw new NotFoundError(MARKER_NOT_FOUND);
    }

    return marker;
  }

  /** A new marker with the next number the place never handed out. */
  async createMarker(
    scope: ActionScope,
    place: LocationWithAsset,
    command: CreateLocationMarkerDto,
  ): Promise<LocationMarkerRow> {
    assertNotArchived(place);
    await lockForKey(scope.tx, `location-markers:${place.location.id}`);

    return scope.create(this.trackedMarker, {
      campaignId: place.location.campaignId,
      locationId: place.location.id,
      assetId: place.asset.id,
      number: (await this.repository.findHighestMarkerNumber(scope.tx, place.location.id)) + 1,
      label: command.label,
      targetAssetId: command.targetAssetId ?? null,
      gmNote: command.gmNote ?? null,
      x: command.x,
      y: command.y,
      showLabel: command.showLabel,
      visibility: command.visibility,
    });
  }

  async updateMarker(
    scope: ActionScope,
    place: LocationWithAsset,
    markerId: string,
    command: UpdateLocationMarkerDto,
  ): Promise<LocationMarkerRow> {
    const { expectedVersion, ...fields } = command;
    const marker = await this.requireMarker(scope.tx, place, markerId);
    const set = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
    const result = await scope.change(this.trackedMarker, marker.id, () => ({ set, baseVersion: expectedVersion }));

    return result.row;
  }

  /** Removes a marker; a version older than the stored one is a conflict (412). */
  async deleteMarker(
    scope: ActionScope,
    place: LocationWithAsset,
    markerId: string,
    expectedVersion: number,
  ): Promise<void> {
    const marker = await this.requireMarker(scope.tx, place, markerId);

    if (marker.version !== expectedVersion) {
      throw new VersionConflictError("The marker changed meanwhile", { markerId });
    }

    await scope.softDelete(this.trackedMarker, marker.id);
  }
}

/** Places put on a view or marked anew must not be archived; changes of existing rows check it in the guard. */
function assertNotArchived(place: LocationWithAsset): void {
  if (place.asset.status === "ARCHIVED") {
    throw new ConflictError("Archived locations cannot be modified", { assetId: place.asset.id });
  }
}
