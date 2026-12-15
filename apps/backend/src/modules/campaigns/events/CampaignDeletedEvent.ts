import type { DomainEvent } from "#core/events/DomainEvent";

export const CAMPAIGN_DELETED_EVENT = "campaigns.campaign.deleted";

/**
 * The game master deleted the campaign for good. Nothing of it is left to load, so the event names
 * the accounts that belonged to it, the letters they got (written with the deletion) and the
 * accounts whose letters about it (invitations) went with it.
 */
export type CampaignDeletedEvent = DomainEvent<
  typeof CAMPAIGN_DELETED_EVENT,
  { ownerUserId: string; memberIds: string[]; letterIds: string[]; lostLetterRecipientIds: string[] }
>;
