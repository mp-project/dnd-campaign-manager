import { z } from "zod";

import { paginationDto, uuidDto } from "#core/http/dto";

/** `current` lists the letters not archived, `archive` the archived ones; newest first. */
export const RequestNotificationsQuerySchema = z
  .strictObject({
    tab: z.enum(["current", "archive"]).default("current"),
  })
  .extend(paginationDto.shape);

export const RequestNotificationParamsSchema = z.strictObject({
  notificationId: uuidDto,
});

export type RequestNotificationsQueryDto = z.infer<typeof RequestNotificationsQuerySchema>;
export type RequestNotificationParamsDto = z.infer<typeof RequestNotificationParamsSchema>;
