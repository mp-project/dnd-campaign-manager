import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { REST_KINDS } from "#src/modules/characters/domain/CharacterState";

/**
 * A rest of the whole group, started by the game master: every active character of the campaign,
 * or the ones named. A short rest refills what comes back after one; hit dice each player spends
 * on their own sheet.
 */
export const GroupRestSchema = z.strictObject({
  kind: z.enum(REST_KINDS),
  characterIds: z.array(uuidDto).min(1).max(50).optional(),
});

export type GroupRestDto = z.infer<typeof GroupRestSchema>;
