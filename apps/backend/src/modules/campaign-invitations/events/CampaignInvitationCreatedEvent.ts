import type { DomainEvent } from "#core/events/DomainEvent";

/** An invitation went out (its mail was accepted by the server); ids only. */
export type CampaignInvitationCreatedEvent = DomainEvent<
  "campaign-invitations.invitation.created",
  { invitationId: string }
>;
