import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseNotificationDto,
  toNotificationResponse,
} from "#src/modules/notifications/domain/dto/ResponseNotificationDto";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** Moves the own letter to the archive (read with it); again keeps the first time. */
export class ArchiveNotificationUseCase {
  constructor(private readonly service: NotificationsService) {}

  async execute(context: RequestContext, notificationId: string): Promise<ResponseNotificationDto> {
    const row = await this.service.requireOwn(context, notificationId);

    return toNotificationResponse(
      await this.service.change(context, notificationId, "notifications.archive", { archivedAt: row.archivedAt ?? new Date(), readAt: row.readAt ?? new Date() }),
    );
  }
}
