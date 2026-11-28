import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseNotificationDto,
  toNotificationResponse,
} from "#src/modules/notifications/domain/dto/ResponseNotificationDto";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** Brings the own letter back from the archive. */
export class RestoreNotificationUseCase {
  constructor(private readonly service: NotificationsService) {}

  async execute(context: RequestContext, notificationId: string): Promise<ResponseNotificationDto> {
    return toNotificationResponse(
      await this.service.change(context, notificationId, "notifications.restore", { archivedAt: null }),
    );
  }
}
