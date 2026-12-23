import { z } from "zod";

import { UserBaseSchema } from "#src/modules/users/domain/dto/BaseUsersDto";

/**
 * Deleting the own account names it once more (the display name as it is now), so a stray click or
 * a stale page in another tab can't delete it.
 */
export const RequestAccountDeletionSchema = z.strictObject({
  confirmName: UserBaseSchema.shape.displayName,
});

export type RequestAccountDeletionDto = z.infer<typeof RequestAccountDeletionSchema>;
