import type { RequestContext } from "#core/http/requestContext";
import type { ResponseUnreadNotificationCountDto } from "#src/modules/notifications/domain/dto/ResponseNotificationDto";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** Marks every unread current letter of the account read; archived ones stay as they are. */
export class ReadAllNotificationsUseCase {
  constructor(private readonly service: NotificationsService) {}

  async execute(context: RequestContext): Promise<ResponseUnreadNotificationCountDto> {
    const userId = this.service.requireUserId(context);

    await this.service.readAll(userId);

    return { unread: await this.service.repository.countUnread(this.service.db, userId) };
  }
}
