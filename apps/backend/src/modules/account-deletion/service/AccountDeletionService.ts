import type { AccountErasure } from "#core/account/accountErasure";
import type { IdentityPort } from "#core/auth/identity";
import type { TransactionManager } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { reportErrorInContext } from "#core/log/reportError";
import type { PushPort } from "#core/push/port";
import type { PresencePort } from "#core/realtime/presence";
import type { AuthModuleDependencies } from "#src/modules/auth/index";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long address, the account's own history and its sign-ins stay after the content went. */
const ACCOUNT_RETENTION_MS = 90 * DAY_MS;
/** Accounts handled per run and stage; the rest waits for the next run. */
const BATCH_SIZE = 20;
const USER_ENTITY_TYPE = "user";

type DueAccount = Awaited<ReturnType<AuthModuleDependencies["accounts"]["listDueForErasure"]>>[number];

/**
 * Deletes accounts in two stages (`accounts.deletion`, every hour in the worker):
 *
 * 1. Erasure, for accounts asked to be deleted: the provider account, every campaign and the
 *    library the account owns (deleted for good like its game master would, the letters naming the
 *    account's deletion), then in one transaction what the modules registered (`AccountErasure`:
 *    characters and notes in other campaigns, memberships, letters, packages …) and the profile
 *    (`deletedAt` frees the address for a new account). Push devices and the presence mark after.
 * 2. Anonymizing, 90 days later: the address, the account's own history and its sign-ins.
 *
 * An administrator's `retainUntil` holds both stages. A failing account is reported and tried
 * again in the next run; the others go on.
 */
export class AccountDeletionService {
  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly accounts: AuthModuleDependencies["accounts"],
    private readonly campaigns: CampaignsModuleDependencies,
    private readonly erasure: AccountErasure,
    private readonly history: HistoryPort,
    private readonly ports: {
      identity: IdentityPort | undefined;
      push: PushPort;
      presence: PresencePort;
    },
  ) {}

  async run(now: Date): Promise<void> {
    for (const account of await this.accounts.listDueForErasure(now, BATCH_SIZE)) {
      try {
        await this.erase(account, now);
      } catch (error) {
        reportErrorInContext(error, "Could not delete an account", { task: "accounts.deletion", userId: account.id });
      }
    }

    for (const account of await this.accounts.listDueForAnonymizing(new Date(now.getTime() - ACCOUNT_RETENTION_MS), now, BATCH_SIZE)) {
      try {
        await this.anonymize(account.id, now);
      } catch (error) {
        reportErrorInContext(error, "Could not anonymize a deleted account", { task: "accounts.deletion", userId: account.id });
      }
    }
  }

  private async erase(account: DueAccount, now: Date): Promise<void> {
    // First, so a failure leaves everything as it was and nobody can sign in to a half-deleted account.
    if (account.clerkUserId) await this.ports.identity?.deleteUser(account.clerkUserId);

    const owned = await this.campaigns.service.listAllOwned(account.id);

    for (const campaign of owned) {
      await this.campaigns.discard.execute(
        { actorId: account.id, systemRole: account.systemRole },
        { campaignId: campaign.id, confirmName: campaign.name, reason: "accountDeleted" },
      );
    }

    const afterCommit = await this.transactionManager.inTransaction(async (tx) => {
      if (!(await this.accounts.lockForErasure(tx, account.id))) return null;

      const work = await this.erasure.run(tx, account.id);

      await this.accounts.eraseProfile(tx, account.id, now);

      return work;
    });

    if (!afterCommit) return;

    await this.accounts.forget(account.id);
    logEvent(LOG_EVENTS.account.erased, { id: account.id, campaigns: owned.length }, { actor: "job" });

    for (const work of [
      ...afterCommit,
      () => this.ports.push.deleteUser(account.id),
      () => this.ports.presence.forget(account.id),
    ]) {
      try {
        await work();
      } catch (error) {
        // The account is gone already; storage leftovers are swept by the cleanups, devices expire.
        reportErrorInContext(error, "Work after deleting an account failed", { task: "accounts.deletion", userId: account.id });
      }
    }
  }

  private async anonymize(accountId: string, now: Date): Promise<void> {
    await this.transactionManager.inTransaction(async (tx) => {
      await this.history.deleteHistoryOf(tx, USER_ENTITY_TYPE, [accountId]);
      await this.accounts.anonymize(tx, accountId, now);
    });
    logEvent(LOG_EVENTS.account.anonymized, { id: accountId }, { actor: "job" });
  }
}
