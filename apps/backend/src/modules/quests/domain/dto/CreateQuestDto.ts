import { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { QuestBaseSchema } from "#src/modules/quests/domain/dto/BaseQuestDto";

/**
 * Asset and quest are created in one action, always in the state `PLANNED` and its first run; the
 * state changes through its own route (it books the group's reputation).
 */
export const CreateQuestSchema = QuestBaseSchema.pick({ name: true }).extend({
  summary: QuestBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  type: QuestBaseSchema.shape.type.default("SIDE"),
  giverAssetId: QuestBaseSchema.shape.giverAssetId.optional(),
  handInAssetId: QuestBaseSchema.shape.handInAssetId.optional(),
  locationAssetId: QuestBaseSchema.shape.locationAssetId.optional(),
  description: QuestBaseSchema.shape.description.default(""),
  gmNotes: QuestBaseSchema.shape.gmNotes.optional(),
  goals: QuestBaseSchema.shape.goals.default([]),
  prerequisites: QuestBaseSchema.shape.prerequisites.default([]),
  items: QuestBaseSchema.shape.items.default([]),
  rewards: QuestBaseSchema.shape.rewards.default({ experience: null, coins: [], items: [], other: null, reputation: [] }),
  repeatable: QuestBaseSchema.shape.repeatable.default(false),
  maxRuns: QuestBaseSchema.shape.maxRuns.optional(),
}).refine((value) => value.repeatable || value.maxRuns == null, {
  message: "Only a repeatable quest has a number of runs",
  path: ["maxRuns"],
});

export type CreateQuestDto = z.infer<typeof CreateQuestSchema>;
