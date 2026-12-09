import { z } from "zod";

import {
  ReputationAccountBaseSchema,
  ReputationNoteSchema,
  ReputationPointsSchema,
} from "#src/modules/reputation/domain/dto/BaseReputationDto";

/** Opens an account for a subject, optionally with the points the group starts with (and why). */
export const CreateReputationAccountSchema = ReputationAccountBaseSchema.pick({ subjectAssetId: true }).extend({
  points: ReputationPointsSchema.default(0),
  note: ReputationNoteSchema.optional(),
});

export type CreateReputationAccountDto = z.infer<typeof CreateReputationAccountSchema>;
