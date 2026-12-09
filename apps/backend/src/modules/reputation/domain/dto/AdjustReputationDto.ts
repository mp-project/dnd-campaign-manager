import { z } from "zod";

import { ReputationEntryBaseSchema, ReputationNoteSchema } from "#src/modules/reputation/domain/dto/BaseReputationDto";

/** A change by hand: how many points (not 0) and why, always with a note. */
export const AdjustReputationSchema = z.strictObject({
  delta: ReputationEntryBaseSchema.shape.delta.refine((delta) => delta !== 0, { message: "A change must not be 0" }),
  note: ReputationNoteSchema,
});

export type AdjustReputationDto = z.infer<typeof AdjustReputationSchema>;

/** Takes an entry back; the note is optional, the entry it takes back says what. */
export const ReverseReputationEntrySchema = z.strictObject({
  note: ReputationNoteSchema.optional(),
});

export type ReverseReputationEntryDto = z.infer<typeof ReverseReputationEntrySchema>;
