import type { AppDatabase } from "#core/db/pool";
import { NotFoundError, UnauthenticatedError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { recordChange } from "#core/log/auditLog";
import type { RealtimeBroker } from "#core/realtime/index";
import type {
  CreateNotificationInput,
  NotificationsRepository,
} from "#src/modules/notifications/domain/repository/NotificationsRepository";
import type { NotificationRow } from "#src/modules/notifications/domain/entities/NotificationsTable";

/**
 * Letters to accounts. Modules decide who gets one and with what text (in a durable event handler,
 * so a letter isn't lost) and hand it over with `deliver`; the recipient reads and files them
 * through the `/me/notifications` routes.
 */
export class NotificationsService {
  constructor(
    public readonly db: AppDatabase,
    public readonly repository: NotificationsRepository,
    private readonly realtime: RealtimeBroker,
  ) {}

  /**
   * Writes the letter and tells the recipient's open apps. The same event twice gives one letter
   * (`sourceEventId`), so durable handlers may run again. Returns null for a repeat.
   */
  async deliver(input: CreateNotificationInput): Promise<NotificationRow | null> {
    const row = await this.repository.create(this.db, input);

    if (!row) {
      return null;
    }

    // Written by the worker for whoever caused the event; the recipient didn't act.
    this.record("notifications.deliver", row, { kind: row.kind, messageKey: row.messageKey }, null);
    this.realtime.invalidate(
      { kind: "user", userId: row.userId },
      { resource: "notifications", campaignId: null, ids: [row.id] },
    );

    return row;
  }

  requireUserId(context: RequestContext): string {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    return context.actorId;
  }

  /** The letter if it is the account's own; everything else is 404. */
  async requireOwn(context: RequestContext, notificationId: string): Promise<NotificationRow> {
    const row = await this.repository.findForUser(
      this.db,
      this.requireUserId(context),
      notificationId,
    );

    if (!row) {
      throw new NotFoundError("Notification not found");
    }

    return row;
  }

  /** Changes the own letter (404 for any other) and tells the account's other open apps. */
  async change(
    context: RequestContext,
    notificationId: string,
    action: string,
    changes: Partial<Pick<NotificationRow, "readAt" | "archivedAt">>,
  ): Promise<NotificationRow> {
    const row = await this.repository.update(
      this.db,
      this.requireUserId(context),
      notificationId,
      changes,
    );

    if (!row) {
      throw new NotFoundError("Notification not found");
    }

    this.record(action, row, changes);
    this.changed(row.userId, row.id);

    return row;
  }

  changed(userId: string, notificationId: string): void {
    this.realtime.invalidate(
      { kind: "user", userId },
      { resource: "notifications", campaignId: null, ids: [notificationId] },
    );
  }

  record(
    action: string,
    row: NotificationRow,
    values?: Record<string, unknown>,
    actorId: string | null = row.userId,
  ): void {
    recordChange({
      action,
      entities: [
        {
          entityType: "notification",
          entityId: row.id,
          ...(values ? { values } : {}),
        },
      ],
      campaignId: row.campaignId,
      actorId,
    });
  }
}
