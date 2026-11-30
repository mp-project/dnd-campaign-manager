import type { EmailMessage, EmailPort } from "#core/email/port";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { maskEmail } from "#core/log/mask";

/** `MAIL_DRIVER=noop`: nothing is sent; a debug event says what would have been. */
export function createNoopEmailPort(): EmailPort {
  return {
    async send(message: EmailMessage): Promise<void> {
      logEvent(LOG_EVENTS.message.emailSkipped, { purpose: message.purpose, to: maskEmail(message.to) });
    },
  };
}
