import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** Deletes the own letter for good; letters have no history. */
export class DeleteNotificationUseCase {
  constructor(private readonly service: NotificationsService) {}

  async execute(context: RequestContext, notificationId: string): Promise<void> {
    const row = await this.service.requireOwn(context, notificationId);

    if (!(await this.service.repository.delete(this.service.db, row.userId, row.id))) {
      throw new NotFoundError("Notification not found");
    }

    this.service.record("notifications.delete", row);
    this.service.changed(row.userId, row.id);
  }
}
