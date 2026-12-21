import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { QuestBaseSchema } from "#src/modules/quests/domain/dto/BaseQuestDto";
import { quests } from "#src/modules/quests/domain/entities/QuestsTable";
import type { QuestRow } from "#src/modules/quests/domain/repository/QuestsRepository";

export const QUEST_ENTITY_TYPE = "quest";

export const QUEST_ACTIONS = actionNames(ACTION_EVENTS.quest);

/** Actions GMs may undo in the history of the quest's asset: changes that touch the asset. */
export const QUEST_ASSET_ACTIONS: readonly string[] = [QUEST_ACTIONS.update, QUEST_ACTIONS.delete, QUEST_ACTIONS.restore];

type TrackedQuestDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a quest whose asset is archived. */
  assertChangeable(row: QuestRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of quests: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights. State and run are not undone
 * through the history: they come with bookings of the group's reputation, which their own routes
 * write and take back.
 */
export function createTrackedQuest(deps: TrackedQuestDeps) {
  return defineTrackedEntity({
    type: QUEST_ENTITY_TYPE,
    table: quests,
    baseSchema: QuestBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<QuestRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      type: field.value(),
      state: field.value({ revertible: false }),
      run: field.value({ revertible: false }),
      giverAssetId: field.value(),
      handInAssetId: field.value(),
      locationAssetId: field.value(),
      // Long texts and lists, so fewer versions are kept.
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      goals: field.value({ history: "low" }),
      prerequisites: field.value({ history: "low" }),
      items: field.value({ history: "low" }),
      rewards: field.value({ history: "low" }),
      repeatable: field.value(),
      maxRuns: field.value(),
      // Set once when the quest is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    validate: (next) => {
      if (next.maxRuns !== null && !next.repeatable) {
        throw new ValidationError("The quest is invalid", [
          { path: ["maxRuns"], message: "Only a repeatable quest has a number of runs" },
        ]);
      }
      if (next.maxRuns !== null && next.run > next.maxRuns) {
        throw new ValidationError("The quest is invalid", [
          { path: ["maxRuns"], message: "The quest already ran more often" },
        ]);
      }
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedQuest = ReturnType<typeof createTrackedQuest>;
