import type { AppDatabase } from "#core/db/pool";
import { DEFAULT_MESSAGE_AUDIENCE, messageAudienceOf } from "#core/email/locale";
import type { EmailPort } from "#core/email/port";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { reportErrorInContext } from "#core/log/reportError";
import type { UsersRepository } from "#src/modules/users/domain/repository/UsersRepository";
import { renderAccountLockedEmail, renderAccountUnlockedEmail } from "#src/modules/users/email/AccountLockMessages";
import {
  ACCOUNT_LOCKED_EVENT,
  ACCOUNT_UNLOCKED_EVENT,
  type AccountLockedEvent,
  type AccountUnlockedEvent,
} from "#src/modules/users/events/AccountLockEvents";

/**
 * Mails an account that it was locked (with the statement of reasons) or is free again. A locked
 * account can't open its inbox, so there is no letter; an address not confirmed gets nothing (the
 * admin website says so when locking). Skips news that is no longer true by the time it runs (an
 * unlock right after the lock).
 */
@EventHandler(ACCOUNT_LOCKED_EVENT, ACCOUNT_UNLOCKED_EVENT, { durable: true })
export class InformLockedAccountHandler extends AbstractEventHandler<AccountLockedEvent | AccountUnlockedEvent> {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: UsersRepository,
    private readonly emailPort: EmailPort | null,
    private readonly frontendOrigin: string,
  ) {
    super();
  }

  async handle(event: AccountLockedEvent | AccountUnlockedEvent): Promise<void> {
    const user = await this.repository.findById(this.db, event.payload.userId);
    if (!user || !user.emailVerifiedAt || !this.emailPort) return;
    const locked = event.name === ACCOUNT_LOCKED_EVENT;
    if (user.status !== (locked ? "LOCKED" : "ACTIVE")) return;

    const settings = await this.repository.findSettingsByUserId(this.db, user.id);
    const audience = settings ? messageAudienceOf(settings) : DEFAULT_MESSAGE_AUDIENCE;
    const message =
      event.name === ACCOUNT_LOCKED_EVENT
        ? renderAccountLockedEmail(user, audience, this.frontendOrigin)
        : renderAccountUnlockedEmail(event.payload.expired, audience, this.frontendOrigin);

    try {
      await this.emailPort.send({
        purpose: locked ? "account.locked" : "account.unlocked",
        to: user.email,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      reportErrorInContext(error, "Could not mail an account about its lock", { task: "users.lock", userId: user.id });
    }
  }
}
