import type { FastifyBaseLogger } from "fastify";

import { contextLogger, currentLogContext } from "#core/log/logContext";
import type { LogLevel } from "#core/log/logger";
import { timeOrderedUuid } from "#core/uuid";

import type { LogEventContent, LogEventDefinition, LogEventOutcome } from "#core/log/events/definition";

/** Who did it: an account with its role (campaign role in a campaign, else system role), or what ran. */
export type LogEventActor = { id: string; role?: string } | "system" | "job" | "webhook" | "anonymous";

export type LogEventOptions = {
  outcome?: LogEventOutcome;
  /** The event's id when it has one already (the action's id); else a new one. */
  id?: string;
  /** The event that caused this one; else the context's (a job's event). */
  cause?: string | null;
  campaignId?: string | null;
  /** Who acts when the context doesn't say (a webhook, a script) or someone else acted. */
  actor?: LogEventActor;
  level?: LogLevel;
  /** Kept as long as the security events although the type isn't one (a role change). */
  security?: boolean;
  /** An error that belongs to the event; written as `error` without the values libraries put in. */
  error?: unknown;
  /** The logger to write with (the caller's own); else the context's. */
  logger?: FastifyBaseLogger;
};

/** Thrown in tests when a log event's content doesn't fit its schema. */
export class LogEventContentError extends Error {}

function actorFromContext(): LogEventActor {
  const context = currentLogContext();

  if (context?.userId) {
    const role = context.campaignRole ?? context.systemRole;

    if (context.actorType && context.actorType !== "user") return context.actorType;

    return role ? { id: context.userId, role } : { id: context.userId };
  }

  if (context?.actorType && context.actorType !== "user") return context.actorType;

  return context?.requestId ? "anonymous" : "system";
}

/**
 * Writes one log event, the way every event line reads: what happened (`event`), who (`actor`),
 * the event's id, what it was about under its subject's name, an error if there was one, then
 * where it belongs (`campaign`, `request`, `cause`). Only what the type's schema allows is written,
 * and only fields that are set. The one way to write events; plain `logger.info` stays for
 * technical notes. Returns the event id.
 */
export function logEvent<Definition extends LogEventDefinition>(
  definition: Definition,
  content: LogEventContent<Definition>,
  options: LogEventOptions = {},
): string {
  const id = options.id ?? timeOrderedUuid();
  const logger = options.logger ?? contextLogger();
  const parsed = definition.schema.safeParse(content);

  if (!parsed.success && process.env.NODE_ENV === "test") {
    throw new LogEventContentError(`Log event '${definition.type}' has content its schema refuses: ${parsed.error.message}`);
  }

  if (!logger) {
    return id;
  }

  const context = currentLogContext();
  const campaignId = options.campaignId === undefined ? context?.campaignId : options.campaignId;
  const cause = options.cause === undefined ? context?.cause : options.cause;
  const outcome = options.outcome ?? "success";

  const line: Record<string, unknown> = {
    event: definition.type,
    actor: options.actor ?? actorFromContext(),
    eventId: id,
    // Outside tests a refused content is left out rather than losing the event.
    [definition.subject]: parsed.success ? parsed.data : { refused: true },
  };

  if (options.error !== undefined) line.error = options.error;
  // A reference is left out where the subject has its key (`campaign.created`, `request.slow`).
  if (campaignId && !("campaign" in line)) line.campaign = campaignId;
  if (context?.requestId && !("request" in line)) line.request = context.requestId;
  if (cause) line.cause = cause;
  if (outcome !== "success") line.outcome = outcome;
  if (options.security ?? definition.security) line.security = true;

  logger[options.level ?? definition.level](line);

  return id;
}
