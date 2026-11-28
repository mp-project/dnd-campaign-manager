import type { RequestContext } from "#core/http/requestContext";
import { createStandardListResponse, encodePaginationCursor } from "#core/http/listResponse";
import type { RequestNotificationsQueryDto } from "#src/modules/notifications/domain/dto/RequestNotificationDto";
import {
  type ResponseNotificationListDto,
  toNotificationResponse,
} from "#src/modules/notifications/domain/dto/ResponseNotificationDto";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** The account's own letters, current or archived, newest first. */
export class ListNotificationsUseCase {
  constructor(private readonly service: NotificationsService) {}

  async execute(
    context: RequestContext,
    query: RequestNotificationsQueryDto,
  ): Promise<ResponseNotificationListDto> {
    const rows = await this.service.repository.listForUser(this.service.db, {
      userId: this.service.requireUserId(context),
      archived: query.tab === "archive",
      limit: query.limit,
      cursor: query.cursor,
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return createStandardListResponse({
      data: page.map(toNotificationResponse),
      limit: query.limit,
      nextCursor:
        rows.length > query.limit && last
          ? encodePaginationCursor({ sortValue: last.createdAt, id: last.id })
          : null,
    });
  }
}
