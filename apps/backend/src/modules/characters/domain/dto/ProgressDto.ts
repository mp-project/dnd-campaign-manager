import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CHARACTER_EXPERIENCE_MAX } from "#src/modules/characters/domain/entities/CharactersTable";

const AWARDS_MAX = 50;

/**
 * Experience points the game master gives (or takes back, negative) per character; a split over the
 * group is worked out by the client. Never below 0.
 */
export const AwardExperienceSchema = z.strictObject({
  awards: z
    .array(
      z.strictObject({
        characterId: uuidDto,
        amount: z
          .number()
          .int()
          .min(-CHARACTER_EXPERIENCE_MAX)
          .max(CHARACTER_EXPERIENCE_MAX)
          .refine((value) => value !== 0, { message: "An award changes something" }),
      }),
    )
    .min(1)
    .max(AWARDS_MAX)
    .refine((rows) => new Set(rows.map((row) => row.characterId)).size === rows.length, { message: "A character is named once" }),
});

export type AwardExperienceDto = z.infer<typeof AwardExperienceSchema>;

/** The level the game master releases by milestone, for every active character or the ones named. */
export const GrantMilestoneSchema = z.strictObject({
  level: z.number().int().min(1).max(20),
  characterIds: z.array(uuidDto).min(1).max(AWARDS_MAX).optional(),
});

export type GrantMilestoneDto = z.infer<typeof GrantMilestoneSchema>;

/** What changed per character: its experience and milestone now. */
export const ResponseProgressChangeSchema = z.strictObject({
  characters: z.array(
    z.strictObject({ characterId: uuidDto, experience: z.number().int(), milestoneLevel: z.number().int().nullable() }),
  ),
});

export type ResponseProgressChangeDto = z.infer<typeof ResponseProgressChangeSchema>;
