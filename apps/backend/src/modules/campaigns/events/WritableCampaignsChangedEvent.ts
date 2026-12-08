import type { DomainEvent } from "#core/events/DomainEvent";

export const WRITABLE_CAMPAIGNS_CHANGED_EVENT = "campaigns.writableCampaigns.changed";

/**
 * Which of an owner's active campaigns are read-only may have changed (another plan, or the owner
 * chose others to stay writable). In-process, best effort: what is read-only is decided when asked
 * (`CampaignWritesPort`), so a missed event changes nothing about the rules, only about clean-up.
 */
export type WritableCampaignsChangedEvent = DomainEvent<typeof WRITABLE_CAMPAIGNS_CHANGED_EVENT, { ownerUserId: string }>;
