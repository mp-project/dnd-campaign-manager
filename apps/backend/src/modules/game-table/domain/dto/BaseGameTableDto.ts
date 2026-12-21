import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";

/** The key of a step or outcome of a scene, as storylines give them. */
const keyDto = z.string().min(1).max(40);

const PRESENT_MAX = 50;

/** Accounts at the table, each once. */
export const presentUserIdsDto = z
  .array(uuidDto)
  .max(PRESENT_MAX)
  .refine((ids) => new Set(ids).size === ids.length, { message: "Each id only once" });

/** One time the group was in a scene. */
export const GameTableVisitBaseSchema = z.strictObject({
  id: uuidDto,
  sessionId: uuidDto.nullable(),
  storylineId: uuidDto,
  sectionId: uuidDto,
  sectionAssetId: uuidDto,
  outcomeKey: keyDto.nullable(),
  doneStepKeys: z.array(keyDto),
  appliedEffectKeys: z.array(keyDto),
  offPlan: z.boolean(),
  enteredAt: isoDateTimeDto,
  /** Null: the current scene. */
  leftAt: isoDateTimeDto.nullable(),
});
