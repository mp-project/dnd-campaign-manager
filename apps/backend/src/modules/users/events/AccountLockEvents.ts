import type { DomainEvent } from "#core/events/DomainEvent";

export const ACCOUNT_LOCKED_EVENT = "users.account.locked";
export const ACCOUNT_UNLOCKED_EVENT = "users.account.unlocked";

/**
 * An administrator locked an account (admin website, in the action that wrote status and lock);
 * the account gets a mail stating the lock, its grounds and the ways to object
 * (`InformLockedAccountHandler`).
 */
export type AccountLockedEvent = DomainEvent<typeof ACCOUNT_LOCKED_EVENT, { userId: string }>;

/**
 * An account's lock ended: an administrator lifted it, or its time ran out (`expired`); the account
 * gets a mail that it can sign in again.
 */
export type AccountUnlockedEvent = DomainEvent<typeof ACCOUNT_UNLOCKED_EVENT, { userId: string; expired: boolean }>;
