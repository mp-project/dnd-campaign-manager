import type { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { assertEventName } from "#core/events/DomainEvent";

type HandlerClass = abstract new (...args: never[]) => AbstractEventHandler<never>;

export type EventHandlerOptions = {
  /**
   * The handler's work must not get lost (letters, mail, push): the action writes its events to the
   * outbox in its own transaction, and the worker runs the handler from a queue, with retries. Such
   * a handler may run twice for one event, so it must be idempotent (the event id helps).
   */
  durable?: boolean;
};

export type EventHandlerInfo = {
  readonly names: readonly string[];
  readonly durable: boolean;
};

// A WeakMap instead of decorator metadata: `Symbol.metadata` is not in Node 26 yet.
const infoByClass = new WeakMap<object, EventHandlerInfo>();

/**
 * Names the events a handler class reacts to: exact names or patterns with `*` for one segment
 * (`history.*.changed`), optionally followed by options (`{ durable: true }`). Only stores them;
 * the module creates the handler with its dependencies and registers it at the event bus, so
 * nothing is shared between apps (tests build many).
 */
export function EventHandler(
  ...args: [string, ...string[]] | [string, ...string[], EventHandlerOptions]
) {
  const parts: readonly (string | EventHandlerOptions)[] = args;
  const last = parts.at(-1);
  const options = typeof last === "object" ? last : {};
  const eventNames = parts.filter((arg): arg is string => typeof arg === "string");

  for (const name of eventNames) {
    assertEventName(name, true);
  }

  return <T extends HandlerClass>(target: T, context: ClassDecoratorContext<T>): void => {
    if (context.kind !== "class") {
      throw new Error("@EventHandler decorates classes only");
    }

    infoByClass.set(target, { names: [...new Set(eventNames)], durable: options.durable === true });
  };
}

/** What `@EventHandler` says about the handler's class; undefined without one. */
export function eventHandlerInfoOf(
  handler: AbstractEventHandler<never>,
): EventHandlerInfo | undefined {
  return infoByClass.get(handler.constructor);
}

/** The names of the handler's class; undefined when the class has no `@EventHandler`. */
export function eventNamesOf(handler: AbstractEventHandler<never>): readonly string[] | undefined {
  return eventHandlerInfoOf(handler)?.names;
}
