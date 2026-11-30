import type { DomainEvent } from "#core/events/DomainEvent";

/**
 * An account has a verified address it didn't have before: created, linked to its provider
 * identity, or a new verified address copied from the provider. What was sent to the address before
 * the account had it (invitations by email) can reach the account now. Ids only.
 */
export type AccountAddressConfirmedEvent = DomainEvent<"auth.account.addressConfirmed", { userId: string }>;
