import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { LocationBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationDto";
import { locations } from "#src/modules/locations/domain/entities/LocationsTable";
import type { LocationRow } from "#src/modules/locations/domain/repository/LocationsRepository";

export const LOCATION_ENTITY_TYPE = "location";

export const LOCATION_ACTIONS = actionNames(ACTION_EVENTS.location);

/**
 * Actions GMs may undo in the history of the place's asset: changes that touch the asset, and
 * moving it on the maps and its markers, which hang off it.
 */
export const LOCATION_ASSET_ACTIONS: readonly string[] = [
  LOCATION_ACTIONS.update,
  LOCATION_ACTIONS.delete,
  LOCATION_ACTIONS.restore,
  LOCATION_ACTIONS.savePositions,
  LOCATION_ACTIONS.createMarker,
  LOCATION_ACTIONS.updateMarker,
  LOCATION_ACTIONS.deleteMarker,
];

type TrackedLocationDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /**
   * Refuses changes to a place whose asset is archived. Where it lies, its connections and the
   * other rules across rows are checked at the end of the action (`LocationsService.verifyContent`).
   */
  assertChangeable(row: LocationRow, db: AppDatabase): Promise<void>;
};

/** Rules across the fields of one place, on the merged state. */
function validateLocation(next: LocationRow): void {
  const issues: { path: string[]; message: string }[] = [];

  if (next.accessibility === "OPEN" && next.accessCondition !== null) {
    issues.push({ path: ["accessCondition"], message: "An open place has no condition of entry" });
  }

  if (next.secretRevealedAt !== null && next.secret === null) {
    issues.push({ path: ["secretRevealed"], message: "There is no secret to reveal" });
  }

  if (next.parentId === next.id) {
    issues.push({ path: ["parentId"], message: "A place can't lie in itself" });
  }

  if (next.connections.some((connection) => connection.targetId === next.id)) {
    issues.push({ path: ["connections"], message: "A place has no way to itself" });
  }

  if (issues.length > 0) {
    throw new ValidationError("The location is invalid", issues);
  }
}

/**
 * History rules of places: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights.
 */
export function createTrackedLocation(deps: TrackedLocationDeps) {
  return defineTrackedEntity({
    type: LOCATION_ENTITY_TYPE,
    table: locations,
    baseSchema: LocationBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    // Accessibility and its condition, and the secret and its reveal, only make sense together.
    groups: [
      ["accessibility", "accessCondition"],
      ["secret", "secretRevealedAt"],
    ],
    access: campaignHistoryAccess<LocationRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      parentId: field.value(),
      locationType: field.value(),
      accessibility: field.value(),
      accessCondition: field.value(),
      epithet: field.value(),
      ambienceAssetIds: field.value(),
      condition: field.value(),
      // Long texts and lists, so fewer versions are kept.
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      secret: field.value({ history: "low" }),
      secretRevealedAt: field.value(),
      connections: field.value({ history: "low" }),
      // Set once when the place is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    validate: (next) => {
      validateLocation(next);
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedLocation = ReturnType<typeof createTrackedLocation>;
