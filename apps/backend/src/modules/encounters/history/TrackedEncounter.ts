import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { EncounterBaseSchema } from "#src/modules/encounters/domain/dto/BaseEncounterDto";
import { encounters } from "#src/modules/encounters/domain/entities/EncountersTable";
import type { EncounterRow } from "#src/modules/encounters/domain/repository/EncountersRepository";

export const ENCOUNTER_ENTITY_TYPE = "encounter";

export const ENCOUNTER_ACTIONS = actionNames(ACTION_EVENTS.encounter);

/** Actions GMs may undo in the history of the encounter's asset: changes that touch the asset. */
export const ENCOUNTER_ASSET_ACTIONS: readonly string[] = [
  ENCOUNTER_ACTIONS.update,
  ENCOUNTER_ACTIONS.delete,
  ENCOUNTER_ACTIONS.restore,
];

type TrackedEncounterDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to an encounter whose asset is archived. */
  assertChangeable(row: EncounterRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of encounters: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights. State and outcome are not undone
 * through the history: they come with bookings of the group's reputation, which their own route
 * writes and takes back.
 */
export function createTrackedEncounter(deps: TrackedEncounterDeps) {
  return defineTrackedEntity({
    type: ENCOUNTER_ENTITY_TYPE,
    table: encounters,
    baseSchema: EncounterBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<EncounterRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      type: field.value(),
      state: field.value({ revertible: false }),
      outcome: field.value({ revertible: false }),
      locationAssetId: field.value(),
      opposingAlignment: field.value(),
      triggerTiming: field.value(),
      triggerText: field.value(),
      playlistAssetId: field.value(),
      soundAssetIds: field.value(),
      difficultyOverride: field.value(),
      partySize: field.value(),
      partyLevel: field.value(),
      // Long texts and lists, so fewer versions are kept.
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      phases: field.value({ history: "low" }),
      challenges: field.value({ history: "low" }),
      monsters: field.value({ history: "low" }),
      npcs: field.value({ history: "low" }),
      rewards: field.value({ history: "low" }),
      battlemap: field.value({ history: "low" }),
      // Set once when the encounter is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    validate: (next) => {
      if ((next.partySize === null) !== (next.partyLevel === null)) {
        throw new ValidationError("The encounter is invalid", [
          { path: ["partyLevel"], message: "The group's size and level go together" },
        ]);
      }
      if ((next.state === "COMPLETED") !== (next.outcome !== null)) {
        throw new ValidationError("The encounter is invalid", [
          { path: ["outcome"], message: "A completed encounter has an outcome, the other states none" },
        ]);
      }
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedEncounter = ReturnType<typeof createTrackedEncounter>;
