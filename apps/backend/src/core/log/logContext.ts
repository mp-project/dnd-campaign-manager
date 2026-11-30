import { AsyncLocalStorage } from "node:async_hooks";

import type { FastifyBaseLogger } from "fastify";

/**
 * What every log line written during one request or task carries, without passing a logger
 * around: services log with the app logger and still get the request id and the actor.
 */
export type LogContext = {
  requestId?: string;
  userId?: string | null;
  campaignId?: string | null;
  /** Background work outside a request (worker job, start-up task, script). */
  task?: string;
  /** Who acts, for the `actor` of log events; `user` when `userId` is set, else from where it runs. */
  actorType?: "user" | "anonymous" | "system" | "webhook" | "job";
  systemRole?: string | null;
  campaignRole?: string | null;
  /** The action that caused this work (a job's event), written as `cause` of its log events. */
  cause?: string | null;
  /** The logger of the app serving the request; not written into lines. */
  logger?: FastifyBaseLogger;
};

const storage = new AsyncLocalStorage<LogContext>();

let processLogger: FastifyBaseLogger | undefined;

/** The logger for lines outside a request (log events in scripts, start-up tasks). */
export function installProcessLogger(logger: FastifyBaseLogger): void {
  processLogger = logger;
}

/** The request's logger, else the process logger; undefined in tests without either. */
export function contextLogger(): FastifyBaseLogger | undefined {
  return storage.getStore()?.logger ?? processLogger;
}


export function currentLogContext(): LogContext | undefined {
  return storage.getStore();
}

export function runWithLogContext<T>(context: LogContext, work: () => T): T {
  return storage.run(context, work);
}

/** Not written into plain lines: the logger, and what only log events carry (actor and cause). */
const EVENTS_ONLY = new Set(["logger", "actorType", "systemRole", "campaignRole", "cause"]);

/** Fields for pino's `mixin`: only the ones that are set, so lines stay short. */
export function logContextFields(): Record<string, unknown> {
  const context = storage.getStore();

  if (!context) {
    return {};
  }

  const fields: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(context)) {
    if (!EVENTS_ONLY.has(key) && value !== undefined && value !== null) {
      fields[key] = value;
    }
  }

  return fields;
}
