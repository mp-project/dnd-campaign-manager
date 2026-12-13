import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { CharacterClassesSchema } from "#src/modules/characters/domain/dto/CharacterBuildDto";

/**
 * One level more: the classes as they are after it (one row a level higher, or a new class at
 * level 1, with the new choices answered as far as wanted) and how the new level's hit points come
 * about: the class's fixed value, rolled by the server, or rolled at the table and typed.
 */
export const LevelUpSchema = z
  .strictObject({
    classes: CharacterClassesSchema,
    hitPoints: z.discriminatedUnion("mode", [
      z.strictObject({ mode: z.literal("FIXED") }),
      z.strictObject({ mode: z.literal("ROLL") }),
      z.strictObject({ mode: z.literal("TYPED"), value: z.number().int().min(1).max(12) }),
    ]),
    expectedAssetVersion: z.coerce.number().int().positive(),
  })
  .extend(expectedVersionDto.shape);

export type LevelUpDto = z.infer<typeof LevelUpSchema>;
