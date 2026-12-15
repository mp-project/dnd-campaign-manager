import { sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";

import type { AppDatabase } from "#core/db/pool";
import { eventOutbox } from "#core/db/schemas/eventOutbox.table";
import type { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import type { DomainEvent } from "#core/events/DomainEvent";
import { eventHandlerInfoOf } from "#core/events/EventHandler";
import { OUTBOX_CHANNEL } from "#core/events/outboxSignal";
import type { ErrorReporter } from "#core/log/errorReporter";
import { reportError, reportErrorInContext } from "#core/log/reportError";

/** Port of the event bus, available as `container.ports.eventBus`. */
export interface EventBus {
  /** Reads the names from `@EventHandler`; throws for a handler without one. */
  register(handler: AbstractEventHandler<never>): void;
  /**
   * Inside the action's transaction, before the commit: writes the events that have a durable
   * handler to the outbox, so the worker handles them even if this process ends right after the
   * commit, and notifies the worker (delivered at the commit). Events without one write nothing.
   */
  record(db: AppDatabase, events: readonly DomainEvent[]): Promise<void>;
  /**
   * After the commit only. Runs the matching handlers that are not durable one after another, in
   * the order they were registered. Best effort: a failing handler is reported, the others still
   * run, and nothing is undone.
   */
  publish(events: readonly DomainEvent[]): Promise<void>;
  /** Names of the durable handlers for an event (the class names), in registration order. */
  durableHandlersFor(eventName: string): string[];
  /**
   * Runs one durable handler (in the worker, from the job queue). Throws what the handler throws,
   * so the queue tries again.
   */
  handleDurable(event: DomainEvent, handlerName: string): Promise<void>;
}

type Registration = {
  handler: AbstractEventHandler<never>;
  name: string;
  durable: boolean;
  patterns: readonly (readonly string[])[];
};

function matches(pattern: readonly string[], name: readonly string[]): boolean {
  return (
    pattern.length === name.length &&
    pattern.every((segment, index) => segment === "*" || segment === name[index])
  );
}

export class InProcessEventBus implements EventBus {
  private readonly registrations: Registration[] = [];

  /** Without a logger, errors go to the log of the current request or process. */
  constructor(
    private readonly logger?: FastifyBaseLogger,
    private readonly reporter?: ErrorReporter,
  ) {}

  register(handler: AbstractEventHandler<never>): void {
    const info = eventHandlerInfoOf(handler);
    const name = handler.constructor.name;

    if (!info) {
      throw new Error(`Event handler '${name}' has no @EventHandler`);
    }

    if (this.registrations.some((registration) => registration.handler === handler)) {
      throw new Error(`Event handler '${name}' is already registered`);
    }

    // Jobs name their handler by class name, so it has to be unique among durable ones.
    if (info.durable && this.registrations.some((entry) => entry.durable && entry.name === name)) {
      throw new Error(`Durable event handler '${name}' is already registered`);
    }

    this.registrations.push({
      handler,
      name,
      durable: info.durable,
      patterns: info.names.map((pattern) => pattern.split(".")),
    });
  }

  async record(db: AppDatabase, events: readonly DomainEvent[]): Promise<void> {
    const durable = events.filter((event) => this.durableHandlersFor(event.name).length > 0);

    if (durable.length === 0) {
      return;
    }

    await db
      .insert(eventOutbox)
      .values(
        durable.map((event) => ({
          eventId: event.id,
          name: event.name,
          campaignId: event.campaignId,
          actorId: event.actorId,
          actionId: event.actionId ?? null,
          occurredAt: event.occurredAt,
          payload: event.payload ?? null,
        })),
      )
      .onConflictDoNothing();
    // Wakes the relay (`OutboxSignal`) once the transaction commits.
    await db.execute(sql`select pg_notify(${OUTBOX_CHANNEL}, '')`);
  }

  async publish(events: readonly DomainEvent[]): Promise<void> {
    // Domain events get no log line of their own: the action that emitted them has one, and the
    // jobs they cause name it as their `cause`.
    for (const event of events) {
      for (const registration of this.matching(event.name)) {
        if (registration.durable) {
          continue;
        }

        try {
          await (registration.handler as AbstractEventHandler).handle(event);
        } catch (error) {
          // A handler only follows up on a committed change; the others still run.
          this.report(error, {
            task: "events.handler",
            eventName: event.name,
            eventId: event.id,
            handler: registration.name,
          });
        }
      }
    }
  }

  durableHandlersFor(eventName: string): string[] {
    return this.matching(eventName)
      .filter((registration) => registration.durable)
      .map((registration) => registration.name);
  }

  async handleDurable(event: DomainEvent, handlerName: string): Promise<void> {
    const registration = this.matching(event.name).find(
      (entry) => entry.durable && entry.name === handlerName,
    );

    // The handler was removed or renamed since the event was recorded: the job fails and stays in
    // the queue's failed list, where it can be looked at.
    if (!registration) {
      throw new Error(`No durable event handler '${handlerName}' for '${event.name}'`);
    }

    await (registration.handler as AbstractEventHandler).handle(event);
  }

  private matching(eventName: string): Registration[] {
    const name = eventName.split(".");

    return this.registrations.filter(({ patterns }) =>
      patterns.some((pattern) => matches(pattern, name)),
    );
  }

  private report(error: unknown, context: Record<string, string>): void {
    if (this.logger) {
      reportError(this.logger, error, "Event handler failed", context, this.reporter);
    } else {
      reportErrorInContext(error, "Event handler failed", context);
    }
  }
}
