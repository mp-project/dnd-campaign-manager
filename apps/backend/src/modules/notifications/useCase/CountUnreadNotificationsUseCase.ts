import type { RequestContext } from "#core/http/requestContext";
import type { ResponseUnreadNotificationCountDto } from "#src/modules/notifications/domain/dto/ResponseNotificationDto";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** How many current letters the account hasn't read; the number on the letter stack. */
export class CountUnreadNotificationsUseCase {
  constructor(private readonly service: NotificationsService) {}

  async execute(context: RequestContext): Promise<ResponseUnreadNotificationCountDto> {
    const userId = this.service.requireUserId(context);

    return { unread: await this.service.repository.countUnread(this.service.db, userId) };
  }
}
