import { randomUUID } from "node:crypto";

import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError } from "#core/error/http/index";
import type { EventBus } from "#core/events/EventBus";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { SessionReminderKind } from "#src/modules/sessions/domain/entities/SessionsTable";
import type { SessionsRepository, SessionWithAsset } from "#src/modules/sessions/domain/repository/SessionsRepository";
import { SESSION_REMINDED_EVENT } from "#src/modules/sessions/events/SessionEvents";

/** How long before the start, or the answer date, the automatic reminder goes out. */
const SESSION_REMINDER_LEAD_MS = 24 * 60 * 60 * 1000;
/** A session invited less long ago gets no automatic reminder yet: the invitation was the news. */
const INVITED_BEFORE_MS = 60 * 60 * 1000;
/** Sessions handled per kind and run; the next run (a minute later) takes the rest. */
const BATCH = 50;
/** How often the worker looks for due reminders. */
export const SESSION_REMINDER_INTERVAL_MS = 60 * 1000;

/**
 * Reminders to the participants of invited sessions. The worker looks every minute for those due
 * (`runDue`): a day before the start to everyone who said yes, a day before the answer date to those
 * who haven't answered. The game master can remind the open ones any time (`remindOpen`). Each
 * reminder is an event in the outbox, recorded in the transaction that claims it, and the letters,
 * push and mail come from `InformSessionParticipantsHandler`. The database decides what is due, so a
 * moved session reminds again for its new time, and nothing waits in Redis.
 */
export class SessionRemindersService {
  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: SessionsRepository,
    private readonly eventBus: EventBus,
  ) {}

  /** Records every automatic reminder due at `now`. */
  async runDue(now: Date): Promise<void> {
    for (const kind of ["START", "ANSWER"] as const) {
      const due = await this.repository.listDueReminders(this.db, kind, now, {
        leadMs: SESSION_REMINDER_LEAD_MS,
        invitedBeforeMs: INVITED_BEFORE_MS,
        limit: BATCH,
      });

      for (const reminder of due) {
        const userIds = await this.transactionManager.inTransaction(async (tx) => {
          // The list was read without locks: under the session's lock it must still be due for the
          // same time (not moved, called off, archived meanwhile), else nothing is claimed.
          await this.repository.lockForUpdate(tx, reminder.sessionId);
          const [still] = await this.repository.listDueReminders(tx, kind, now, {
            leadMs: SESSION_REMINDER_LEAD_MS,
            invitedBeforeMs: INVITED_BEFORE_MS,
            limit: 1,
            sessionId: reminder.sessionId,
          });

          if (!still || still.dueFor.getTime() !== reminder.dueFor.getTime()) return [];
          if (!(await this.repository.createReminder(tx, { ...reminder, kind, sentAt: now }))) return [];

          const found = await this.repository.findById(tx, reminder.sessionId);

          return found ? this.record(tx, found, kind, null, now) : [];
        });

        if (userIds.length > 0) {
          logEvent(
            LOG_EVENTS.session.reminded,
            { id: reminder.sessionId, reminder: kind, count: userIds.length, manual: false },
            { campaignId: reminder.campaignId },
          );
        }
      }
    }
  }

  /**
   * The game master reminds the participants who haven't answered; returns whom. Only while the
   * session is invited and hasn't started; 409 `noneOpen` when everybody answered. The caller logs
   * `session.reminded` after the commit.
   */
  async remindOpen(tx: AppDatabase, found: SessionWithAsset, actorId: string, now: Date): Promise<string[]> {
    const { session, asset } = found;

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived sessions cannot be modified", { assetId: asset.id });
    }
    if (session.state !== "INVITED") {
      throw new ConflictError("The session takes no answers", {
        reason: session.state === "CANCELLED" ? "cancelled" : "notInvited",
      });
    }
    if (session.startsAt.getTime() <= now.getTime()) {
      throw new ConflictError("The session has started already", { reason: "started" });
    }

    const userIds = await this.record(tx, found, "ANSWER", actorId, now);

    if (userIds.length === 0) {
      throw new ConflictError("Every participant answered", { reason: "noneOpen" });
    }

    return userIds;
  }

  /** Whom a reminder of `kind` is for now, and its event; nothing when nobody. */
  private async record(
    tx: AppDatabase,
    { session }: SessionWithAsset,
    kind: SessionReminderKind,
    actorId: string | null,
    now: Date,
  ): Promise<string[]> {
    const answers = new Map(
      (await this.repository.listResponses(tx, [session.id])).map((answer) => [answer.userId, answer.response]),
    );
    const userIds = session.participantIds.filter((userId) =>
      kind === "START" ? answers.get(userId) === "YES" : !answers.has(userId),
    );

    if (userIds.length === 0) return [];

    await this.eventBus.record(tx, [
      {
        id: randomUUID(),
        name: SESSION_REMINDED_EVENT,
        occurredAt: now,
        campaignId: session.campaignId,
        actorId,
        payload: { sessionId: session.id, userIds, reminder: kind },
      },
    ]);

    return userIds;
  }
}
