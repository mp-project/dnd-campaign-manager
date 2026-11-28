import { z } from "zod";

import { standardListResponseDto } from "#core/http/dto";
import { NotificationBaseSchema } from "#src/modules/notifications/domain/dto/BaseNotificationDto";
import type { NotificationRow } from "#src/modules/notifications/domain/entities/NotificationsTable";

export const ResponseNotificationSchema = NotificationBaseSchema;

export const ResponseNotificationListSchema = standardListResponseDto(ResponseNotificationSchema);

export const ResponseUnreadNotificationCountSchema = z.strictObject({
  unread: z.number().int().nonnegative(),
});

export type ResponseNotificationDto = z.infer<typeof ResponseNotificationSchema>;
export type ResponseNotificationListDto = z.infer<typeof ResponseNotificationListSchema>;
export type ResponseUnreadNotificationCountDto = z.infer<
  typeof ResponseUnreadNotificationCountSchema
>;

export function toNotificationResponse(row: NotificationRow): ResponseNotificationDto {
  return {
    id: row.id,
    kind: row.kind,
    campaignId: row.campaignId,
    messageKey: row.messageKey,
    params: row.params,
    subjectId: row.subjectId,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}
