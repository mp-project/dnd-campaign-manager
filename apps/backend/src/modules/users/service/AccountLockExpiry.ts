import type { IdentityPort } from "#core/auth/identity";
import type { AppDatabase } from "#core/db/pool";
import { authorized } from "#core/history/authorization";
import type { HistoryPort } from "#core/history/types";
import { reportErrorInContext } from "#core/log/reportError";
import type { UsersRepository } from "#src/modules/users/domain/repository/UsersRepository";
import { ACCOUNT_UNLOCKED_EVENT } from "#src/modules/users/events/AccountLockEvents";
import { trackedUser, USER_ACTIONS } from "#src/modules/users/history/TrackedUser";

const BATCH_SIZE = 100;

/**
 * Lifts locks whose time ran out (`accounts.locks`, every hour in the worker): the account becomes
 * active again through the users history (action `user.unlock`, actor `system`), which also drops
 * its cached sign-in state; Clerk lets it sign in again after the commit; the account gets a mail.
 * A failing account is reported and tried again in the next run.
 */
export class AccountLockExpiry {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: UsersRepository,
    private readonly history: HistoryPort,
    private readonly identity: IdentityPort | undefined,
  ) {}

  async run(now: Date): Promise<void> {
    for (const account of await this.repository.listExpiredLocks(this.db, now, BATCH_SIZE)) {
      try {
        await this.unlock(account.id, now);
        if (account.clerkUserId) await this.identity?.unlockUser(account.clerkUserId);
      } catch (error) {
        reportErrorInContext(error, "Could not lift an expired lock", { task: "accounts.locks", userId: account.id });
      }
    }
  }

  private async unlock(userId: string, now: Date): Promise<void> {
    await this.history.runAction(
      { action: USER_ACTIONS.unlock, context: { actorId: null, systemRole: "SYSTEM" }, authorize: async () => authorized() },
      async (scope) => {
        await scope.change(trackedUser, userId, async (current) => {
          if (current.status !== "LOCKED" || !current.lockedUntil || current.lockedUntil > now) return { set: {} };
          scope.emit({ name: ACCOUNT_UNLOCKED_EVENT, campaignId: null, payload: { userId, expired: true } });
          return { set: { status: "ACTIVE", lockedUntil: null, lockReason: null, lockGround: null, lockReported: null } };
        });
      },
    );
  }
}
