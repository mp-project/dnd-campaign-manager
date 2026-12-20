import type { DomainEvent } from "#core/events/DomainEvent";

export const SESSION_INVITED_EVENT = "sessions.session.invited";
export const SESSION_RESCHEDULED_EVENT = "sessions.session.rescheduled";
export const SESSION_CANCELLED_EVENT = "sessions.session.cancelled";
export const SESSION_REMINDED_EVENT = "sessions.session.reminded";
export const SESSION_STARTED_EVENT = "sessions.session.started";

/** Accounts were invited to a session: all participants when it is sent, or those added later. */
type SessionInvitedEvent = DomainEvent<typeof SESSION_INVITED_EVENT, { sessionId: string; userIds: string[] }>;

/**
 * Date, time or place of an invited session changed and the game master wants the participants told;
 * `fields` names what changed, `previousStartsAt` the start before (ISO), `responsesReset` whether they
 * are asked to answer again.
 */
type SessionRescheduledEvent = DomainEvent<
  typeof SESSION_RESCHEDULED_EVENT,
  { sessionId: string; userIds: string[]; fields: string[]; previousStartsAt: string; responsesReset: boolean }
>;

/** An invited session was called off; `userIds` are its participants then. */
type SessionCancelledEvent = DomainEvent<typeof SESSION_CANCELLED_EVENT, { sessionId: string; userIds: string[] }>;

/**
 * A reminder is due: `START` to those who said yes before the start, `ANSWER` to participants without
 * an answer (by the worker before the answers are due, or asked for by the game master). `userIds`
 * are the accounts it was meant for then; the letter goes only to those it still fits.
 */
type SessionRemindedEvent = DomainEvent<
  typeof SESSION_REMINDED_EVENT,
  { sessionId: string; userIds: string[]; reminder: "START" | "ANSWER" }
>;

/** A session was started at the game table; `userIds` are its participants then. */
export type SessionStartedEvent = DomainEvent<typeof SESSION_STARTED_EVENT, { sessionId: string; userIds: string[] }>;

export type SessionLetterEvent =
  | SessionInvitedEvent
  | SessionRescheduledEvent
  | SessionCancelledEvent
  | SessionRemindedEvent;
