import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { StorylineBaseSchema } from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import { storylines } from "#src/modules/storylines/domain/entities/StorylinesTable";
import type { StorylineRow } from "#src/modules/storylines/domain/repository/StorylinesRepository";

export const STORYLINE_ENTITY_TYPE = "storyline";

export const STORYLINE_ACTIONS = actionNames(ACTION_EVENTS.storyline);

/** Actions GMs may undo in the history of the storyline's asset: changes that touch the asset. */
export const STORYLINE_ASSET_ACTIONS: readonly string[] = [
  STORYLINE_ACTIONS.update,
  STORYLINE_ACTIONS.delete,
  STORYLINE_ACTIONS.restore,
];

/** Actions GMs may undo in the history of a scene's asset. */
export const STORYLINE_SECTION_ASSET_ACTIONS: readonly string[] = [
  STORYLINE_ACTIONS.updateSection,
  STORYLINE_ACTIONS.deleteSection,
  STORYLINE_ACTIONS.restoreSection,
];

type TrackedStorylineDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a storyline whose asset is archived. */
  assertChangeable(row: StorylineRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of storylines: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights. Acts, routes and connections (with
 * their conditions) are checked against the scenes at the end of every action
 * (`StorylinesService.verifyGraph`).
 */
export function createTrackedStoryline(deps: TrackedStorylineDeps) {
  return defineTrackedEntity({
    type: STORYLINE_ENTITY_TYPE,
    table: storylines,
    baseSchema: StorylineBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<StorylineRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      structure: field.value(),
      state: field.value(),
      // Long texts and lists, so fewer versions are kept.
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      acts: field.value({ history: "low" }),
      routes: field.value({ history: "low" }),
      connections: field.value({ history: "low" }),
      playlistAssetId: field.value(),
      // Set once when the storyline is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedStoryline = ReturnType<typeof createTrackedStoryline>;
