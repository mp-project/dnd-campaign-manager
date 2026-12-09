import { z } from "zod";

import { nonEmptyPatch } from "#core/http/dto";
import { UserSettingsBaseSchema } from "#src/modules/users/domain/dto/BaseUsersDto";
import { NotificationChannelsSchema } from "#src/modules/users/domain/NotificationChannels";

/** Notification channels may name only some kinds (older clients don't know newer ones); the rest stays. */
export const UpdateSettingsSchema = nonEmptyPatch({
  ...UserSettingsBaseSchema.shape,
  notificationChannels: NotificationChannelsSchema.partial(),
});

export type UpdateSettingsDto = z.infer<typeof UpdateSettingsSchema>;
