import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { adminMessagePush } from "#src/modules/notifications/email/AdminMessages";
import {
  ADMIN_MESSAGE_SENT_EVENT,
  type AdminMessageSentEvent,
} from "#src/modules/notifications/events/AdminMessageEvents";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/**
 * Announces a letter of the Questaria team once: realtime to the recipient's apps and a push if
 * the account wants it. Claimed first, so a repeated job sends nothing twice; a letter withdrawn or
 * deleted meanwhile is skipped.
 */
@EventHandler(ADMIN_MESSAGE_SENT_EVENT, { durable: true })
export class AnnounceAdminMessageHandler extends AbstractEventHandler<AdminMessageSentEvent> {
  constructor(private readonly notifications: NotificationsService) {
    super();
  }

  async handle(event: AdminMessageSentEvent): Promise<void> {
    const letter = await this.notifications.claimAnnouncement(event.payload.notificationId);

    if (!letter) return;

    const subject = typeof letter.params.subject === "string" ? letter.params.subject : "";

    await this.notifications.announce(letter, (locale) => adminMessagePush({ subject, locale }));
  }
}
