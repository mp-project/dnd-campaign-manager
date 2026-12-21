import type { DomainEvent } from "#core/events/DomainEvent";

export const ADMIN_MESSAGE_SENT_EVENT = "notifications.adminMessage.sent";

/**
 * The admin website wrote a letter of the Questaria team (`NotificationsService.writeAdminLetter`)
 * and records this in the same transaction; `AnnounceAdminMessageHandler` then tells the
 * recipient's open apps and pushes it as the account chose (`adminMessages`). Mail is the admin
 * website's own choice per message and sent there.
 */
export type AdminMessageSentEvent = DomainEvent<typeof ADMIN_MESSAGE_SENT_EVENT, { notificationId: string }>;
