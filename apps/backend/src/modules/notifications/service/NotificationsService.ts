import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError, UnauthenticatedError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { MessageLocale } from "#core/email/locale";
import { warnFallback } from "#core/log/warnFallback";
import type { PushPort } from "#core/push/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { NotificationKind } from "#src/modules/notifications/domain/entities/NotificationsTable";
import type { NotificationPreferenceKind, UsersModuleDependencies } from "#src/modules/users/index";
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
/** Which of the account's channel choices (`notificationChannels`) a kind of letter follows. */
const PREFERENCE_OF_KIND: Record<NotificationKind, NotificationPreferenceKind> = {
  CAMPAIGN_INVITATION: "campaignInvitation",
  CAMPAIGN_DELETED: "campaignDeleted",
  SESSION_INVITATION: "sessions",
  SESSION_RESCHEDULED: "sessions",
  SESSION_CANCELLED: "sessions",
  SESSION_REMINDER: "sessions",
  MARKETPLACE_APPROVED: "marketplace",
  MARKETPLACE_REJECTED: "marketplace",
  MARKETPLACE_LOCKED: "marketplace",
  MARKETPLACE_REPORT_RECEIVED: "marketplace",
  MARKETPLACE_REPORT_DECIDED: "marketplace",
  CONTENT_UPDATE: "marketplace",
  ADMIN_MESSAGE: "adminMessages",
};

/** Where a push message leads: the letters of the account. */
const INBOX_PATH = "/konto/postfach";

type DeliverNotificationInput = CreateNotificationInput & {
  /** Title and text of the push message in the recipient's language; without it no push. */
  push?: (locale: MessageLocale) => { title: string; body: string };
};

/** What happened to a letter, by the log event of its type (`letter.read` …). */
type LetterChange = keyof typeof LOG_EVENTS.letter;

export class NotificationsService {
  constructor(
    public readonly db: AppDatabase,
    public readonly repository: NotificationsRepository,
    private readonly realtime: RealtimeBroker,
    private readonly pushPort: PushPort,
    private readonly usersDependencies: UsersModuleDependencies,
    private readonly frontendOrigin: string,
  ) {}

  /**
   * Writes the letter, tells the recipient's open apps and, if the account wants it for this kind,
   * sends a push message to its devices. The same event twice gives one letter (`sourceEventId`)
   * and no second push, so durable handlers may run again. Returns null for a repeat.
   */
  async deliver(input: DeliverNotificationInput): Promise<NotificationRow | null> {
    const { push, ...letter } = input;
    const row = await this.repository.create(this.db, letter);

    if (!row) {
      return null;
    }

    await this.announce(row, push);

    return row;
  }

  /**
   * For letters whose subject disappears with the action that causes them (a deleted campaign):
   * written inside that action's transaction, so they come exactly when it commits. A durable
   * handler then calls `announce` for each. Repeats (same account and source) are skipped.
   */
  async writeLetters(tx: AppDatabase, letters: readonly CreateNotificationInput[]): Promise<NotificationRow[]> {
    const rows: NotificationRow[] = [];

    for (const letter of letters) {
      const row = await this.repository.create(tx, letter);

      if (row) rows.push(row);
    }

    return rows;
  }

  /**
   * Takes back the letters of a kind about subjects that can't be answered any more (invitations
   * of a campaign that became read-only), inside the action's transaction. Hand the result to
   * `withdrawn` after the commit, so the recipients' open apps drop them.
   */
  withdrawLetters(tx: AppDatabase, kind: NotificationRow["kind"], subjectIds: readonly string[]): Promise<NotificationRow[]> {
    return this.repository.deleteAbout(tx, kind, subjectIds);
  }

  /** Logs and announces letters `withdrawLetters` took back. */
  withdrawn(rows: readonly NotificationRow[]): void {
    for (const row of rows) {
      this.record("deleted", row, "system");
      this.changed(row.userId, row.id);
    }
  }

  /**
   * A letter of the Questaria team, written by the admin website inside its transaction (subject and
   * text as typed, shown as they are). Record `ADMIN_MESSAGE_SENT_EVENT` in the same transaction;
   * its handler announces the letter. With `termsVersion` the letter asks the account to agree to
   * that version of the terms of use (a button below the text, `POST /me/terms-acceptance`).
   */
  async writeAdminLetter(
    tx: AppDatabase,
    input: { userId: string; subject: string; body: string; sourceEventId: string; termsVersion?: string | null },
  ): Promise<NotificationRow> {
    const row = await this.repository.create(tx, {
      userId: input.userId,
      campaignId: null,
      kind: "ADMIN_MESSAGE",
      messageKey: "notifications.letters.adminMessage",
      params: { subject: input.subject, body: input.body, ...(input.termsVersion ? { termsVersion: input.termsVersion } : {}) },
      subjectId: null,
      sourceEventId: input.sourceEventId,
    });

    if (!row) {
      throw new ConflictError("A letter of this source exists already", { reason: "letterExists" });
    }

    return row;
  }

  /**
   * Takes back a letter of the Questaria team its recipient hasn't read yet; null when it was read
   * or is gone. Hand the result to `withdrawn` after the commit.
   */
  withdrawUnreadAdminLetter(tx: AppDatabase, notificationId: string): Promise<NotificationRow | null> {
    return this.repository.deleteUnread(tx, "ADMIN_MESSAGE", notificationId);
  }

  /** Accounts whose letters about the campaign go with it, so their inbox can be told. */
  listRecipientsOfCampaign(tx: AppDatabase, campaignId: string): Promise<string[]> {
    return this.repository.listRecipientsOfCampaign(tx, campaignId);
  }

  /**
   * A letter from `writeLetters`, for its one announcement: null when it was announced already (a
   * repeated job) or its recipient deleted it. Claimed before anything is sent, so a job that fails
   * later never sends this letter again (push and mail are hints; the letter itself is there).
   */
  claimAnnouncement(notificationId: string): Promise<NotificationRow | null> {
    return this.repository.claimAnnouncement(this.db, notificationId);
  }

  /** Tells the recipient's open apps about a written letter and pushes it if the account wants. */
  async announce(row: NotificationRow, push?: DeliverNotificationInput["push"]): Promise<void> {
    // Written by the worker for whoever caused the event; the recipient didn't act.
    this.record("delivered", row, "system");
    this.realtime.invalidate(
      { kind: "user", userId: row.userId },
      { resource: "notifications", campaignId: null, ids: [row.id] },
    );

    if (push) {
      await this.sendPush(row, push);
    }
  }

  /**
   * Push is a hint next to the letter: a failure is logged, not thrown, because handling the event
   * again would find the letter written and send nothing anyway.
   */
  private async sendPush(
    row: NotificationRow,
    push: NonNullable<DeliverNotificationInput["push"]>,
  ): Promise<void> {
    if (!this.pushPort.enabled) {
      return;
    }

    const recipient = await this.usersDependencies.service.recipientOf(row.userId, this.db);

    if (!recipient || recipient.status !== "ACTIVE" || !recipient.channels[PREFERENCE_OF_KIND[row.kind]].push) {
      return;
    }

    try {
      await this.pushPort.send(row.userId, {
        ...push(recipient.audience.locale),
        deepLink: new URL(INBOX_PATH, this.frontendOrigin).toString(),
      });
    } catch (error) {
      // Push is best effort (see above); the letter is in the app already.
      warnFallback(error, "Push message could not be sent", { notificationId: row.id });
    }
  }

  /**
   * A push message without a letter, for news that only matters right now (a reputation tier
   * change), if the account wants this kind (`preference`). Best effort like a letter's push: a
   * failure is logged, not thrown. `path` is where it opens in the app.
   */
  async pushHint(
    userId: string,
    preference: "reputationTierChanged" | "sessions",
    message: (locale: MessageLocale) => { title: string; body: string },
    path: string,
  ): Promise<void> {
    if (!this.pushPort.enabled) {
      return;
    }

    const recipient = await this.usersDependencies.service.recipientOf(userId, this.db);

    if (!recipient || recipient.status !== "ACTIVE" || !recipient.channels[preference].push) {
      return;
    }

    try {
      await this.pushPort.send(userId, {
        ...message(recipient.audience.locale),
        deepLink: new URL(path, this.frontendOrigin).toString(),
      });
    } catch (error) {
      // Push is a hint; the change itself is in the app.
      warnFallback(error, "Push message could not be sent", { preference });
    }
  }

  /** A Beams token linking the signed-in account's device; 503 without push settings. */
  pushTokenFor(context: RequestContext): string {
    return this.pushPort.tokenFor(this.requireUserId(context));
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
    change: LetterChange,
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

    this.record(change, row);
    this.changed(row.userId, row.id);

    return row;
  }

  /** Marks all unread current letters of the account read and tells its other open apps once. */
  async readAll(userId: string): Promise<void> {
    const rows = await this.repository.updateAllRead(this.db, userId, new Date());

    if (rows.length === 0) {
      return;
    }

    for (const row of rows) {
      this.record("read", row);
    }
    this.changed(userId);
  }

  changed(userId: string, notificationId?: string): void {
    this.realtime.invalidate(
      { kind: "user", userId },
      { resource: "notifications", campaignId: null, ...(notificationId ? { ids: [notificationId] } : {}) },
    );
  }

  /** The letter's log line, after the change; a delivery is the system's, the rest its recipient's. */
  record(change: LetterChange, row: NotificationRow, actor?: "system"): void {
    logEvent(
      LOG_EVENTS.letter[change],
      { id: row.id, kind: row.kind },
      { campaignId: row.campaignId, ...(actor ? { actor } : {}) },
    );
  }
}
