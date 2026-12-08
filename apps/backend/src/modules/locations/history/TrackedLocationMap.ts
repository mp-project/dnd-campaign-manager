import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import {
  LocationMarkerBaseSchema,
  LocationPositionBaseSchema,
} from "#src/modules/locations/domain/dto/BaseLocationMapDto";
import { locationMarkers, locationPositions } from "#src/modules/locations/domain/entities/LocationMapTables";
import type {
  LocationMarkerRow,
  LocationPositionRow,
} from "#src/modules/locations/domain/repository/LocationMapRepository";

export const LOCATION_POSITION_ENTITY_TYPE = "locationPosition";
export const LOCATION_MARKER_ENTITY_TYPE = "locationMarker";

type TrackedLocationMapDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Positions and markers of an archived place don't change, also not by undoing. */
  assertPlaceChangeable(assetId: string, db: AppDatabase): Promise<void>;
};

/**
 * History rules of a place's position in a view: GMs and editors move places, so only they read
 * the history. It hangs off the place's asset (its history lists it as a child) without changing
 * the place's content, so moving a pin checks nothing at the end of the action.
 */
export function createTrackedLocationPosition(deps: TrackedLocationMapDeps) {
  return defineTrackedEntity({
    type: LOCATION_POSITION_ENTITY_TYPE,
    table: locationPositions,
    baseSchema: LocationPositionBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    contentOfRoot: false,
    // A point is one value: undoing one coordinate alone would put the pin somewhere nobody chose.
    groups: [["x", "y"]],
    access: campaignHistoryAccess<LocationPositionRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      x: field.value(),
      y: field.value(),
      // Set once when the place is put on the view.
      campaignId: field.ignore(),
      locationId: field.ignore(),
      assetId: field.ignore(),
      view: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertPlaceChangeable(next.assetId, db);
    },
  });
}

/** History rules of a marker on a place's picture; like positions, but with its texts. */
export function createTrackedLocationMarker(deps: TrackedLocationMapDeps) {
  return defineTrackedEntity({
    type: LOCATION_MARKER_ENTITY_TYPE,
    table: locationMarkers,
    baseSchema: LocationMarkerBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    contentOfRoot: false,
    groups: [["x", "y"]],
    access: campaignHistoryAccess<LocationMarkerRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      label: field.value(),
      targetAssetId: field.value(),
      gmNote: field.value(),
      x: field.value(),
      y: field.value(),
      showLabel: field.value(),
      visibility: field.value(),
      // Given when it is placed; numbers of removed markers are not handed out again while restorable.
      number: field.ignore(),
      campaignId: field.ignore(),
      locationId: field.ignore(),
      assetId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      if (!next.deletedAt) {
        await deps.assertPlaceChangeable(next.assetId, db);
      }
    },
  });
}

export type TrackedLocationPosition = ReturnType<typeof createTrackedLocationPosition>;
export type TrackedLocationMarker = ReturnType<typeof createTrackedLocationMarker>;
