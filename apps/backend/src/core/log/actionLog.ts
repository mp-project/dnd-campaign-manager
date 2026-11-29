import type { FastifyBaseLogger } from "fastify";

import type { HistoryEvent } from "#core/history/types";
import { actionEventOf, logEvent, type LogEventActor } from "#core/log/events/index";
import { contextLogger, currentLogContext } from "#core/log/logContext";

/** What a committed action hands to its log line. */
export type ActionLogEntry = {
  action: string;
  actionId: string;
  actorId: string | null;
  /** The history events of the action; an action that changed nothing writes no line. */
  events: readonly HistoryEvent[];
  /** What the action added with `scope.describe`, checked against its type's `details`. */
  details?: Readonly<Record<string, unknown>>;
};

/** Thrown in tests for an action the catalog doesn't know. */
export class UnknownActionError extends Error {}

/** The context's actor when it is the one who acted, else the action's own (scripts, jobs). */
function actorOf(entry: ActionLogEntry): LogEventActor | undefined {
  const context = currentLogContext();

  if (context?.userId && context.userId === entry.actorId && context.actorType !== "job") return undefined;

  if (entry.actorId) return { id: entry.actorId };

  return context?.actorType && context.actorType !== "user" ? context.actorType : "system";
}

/**
 * The one line of a committed action: its type from the catalog (`ACTION_EVENTS`, by the stored
 * action name), the action's id as the event id (so log, history and the jobs it caused share it)
 * and the main row as subject: the rows of the type's subject, else those of the first changed
 * entity (undo and restore name the row they were done to).
 */
export function logAction(entry: ActionLogEntry, logger?: FastifyBaseLogger): void {
  const first = entry.events[0];

  if (!first) return;

  const definition = actionEventOf(entry.action);

  if (!definition) {
    if (process.env.NODE_ENV === "test") {
      throw new UnknownActionError(`Action '${entry.action}' has no log event in the catalog (#core/log/catalog)`);
    }

    (logger ?? contextLogger())?.warn({ action: entry.action }, "Action without log event in the catalog");
    return;
  }

  const ofSubject = entry.events.filter((event) => event.entityType === definition.subject);
  const subject = ofSubject.length > 0 ? definition.subject : first.entityType;
  const rows = ofSubject.length > 0 ? ofSubject : entry.events.filter((event) => event.entityType === subject);
  const ids = [...new Set(rows.map((row) => row.entityId))];
  const main = rows[0] ?? first;

  const content: Record<string, unknown> = {
    id: main.entityId,
    ...(ids.length > 1 ? { ids } : { version: main.entityVersion }),
    ...(ids.length === 1 && main.change !== "created" && main.fields.length > 0 ? { fields: main.fields } : {}),
    ...entry.details,
  };
  const actor = actorOf(entry);

  logEvent({ ...definition, subject }, content, {
    id: entry.actionId,
    campaignId: main.campaignId,
    ...(actor ? { actor } : {}),
    ...(logger ? { logger } : {}),
  });
}
