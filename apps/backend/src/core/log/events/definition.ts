import { z, type ZodObject, type ZodRawShape, type ZodType } from "zod";

import type { LogLevel } from "#core/log/logger";

/**
 * What kind of thing happened. Not written into the line; the export hands it to Grafana as
 * `event_category` for the dashboard's panels.
 */
export const LOG_EVENT_CATEGORIES = [
  "change",
  "auth",
  "security",
  "request",
  "job",
  "realtime",
  "message",
  "system",
  "error",
] as const;

export type LogEventCategory = (typeof LOG_EVENT_CATEGORIES)[number];

export type LogEventOutcome = "success" | "failure" | "denied";

/**
 * One kind of log event: its type (`<entity or area>.<what happened>`, e.g. `campaign.created`,
 * `security.accessDenied`), the key its content is written under (`campaign`, `access`), the schema
 * of that content (what may be written; anything else is left out), level and whether it is kept as
 * long as the security events. Defined once, in the catalog (`#core/log/catalog`).
 */
export type LogEventDefinition<Schema extends ZodType = ZodType> = {
  readonly type: string;
  readonly category: LogEventCategory;
  /** The key of the content in the line, usually the entity (`campaign: { id }`). */
  readonly subject: string;
  readonly schema: Schema;
  readonly security: boolean;
  readonly level: LogLevel;
};

export type LogEventContent<Definition extends LogEventDefinition> = z.input<Definition["schema"]>;

/** What an action's line says about its main row; the action may add what its type's `details` allow. */
export const ACTION_SUBJECT_SCHEMA = z.object({
  id: z.string(),
  version: z.number().int().optional(),
  /** Changed fields; not for created rows. */
  fields: z.array(z.string()).optional(),
  /** Several rows of the subject's type (a split, a bulk change): their ids. */
  ids: z.array(z.string()).optional(),
});

/**
 * A write action of the history: the name it is stored under (`note.create`, kept for the history
 * and its undo rights) and the log event written once per committed action (`note.created`).
 */
export type ActionEventDefinition<Schema extends ZodType = ZodType> = LogEventDefinition<Schema> & {
  readonly action: string;
};

/** `<entity or area>.<what happened>`, both lower camel case. */
const TYPE_PATTERN = /^[a-z][a-zA-Z]*\.[a-z][a-zA-Z]*$/;

const catalog = new Map<string, LogEventDefinition>();
const actions = new Map<string, ActionEventDefinition>();

function register<Definition extends LogEventDefinition>(definition: Definition): Definition {
  if (!TYPE_PATTERN.test(definition.type)) {
    throw new Error(`Log event type '${definition.type}' doesn't follow <entity>.<whatHappened>`);
  }

  if (catalog.has(definition.type)) {
    throw new Error(`Log event '${definition.type}' is defined twice`);
  }

  catalog.set(definition.type, definition);

  return definition;
}

/** Defines a kind of log event. Only the catalog (`#core/log/catalog`) calls it (`log.catalog.test.ts`). */
export function defineLogEvent<Schema extends ZodType>(definition: {
  type: string;
  category: LogEventCategory;
  subject: string;
  schema: Schema;
  security?: boolean;
  level?: LogLevel;
}): LogEventDefinition<Schema> {
  return register({
    type: definition.type,
    category: definition.category,
    subject: definition.subject,
    schema: definition.schema,
    security: definition.security ?? definition.category === "security",
    level: definition.level ?? "info",
  });
}

/**
 * Defines the log event of a history action. Its line carries the main row (`subject` is its
 * entity type) and, when given, what `details` allows the action to add (`scope.describe`).
 */
export function defineActionEvent<Details extends ZodRawShape = Record<never, never>>(definition: {
  type: string;
  action: string;
  subject: string;
  security?: boolean;
  details?: Details;
}): ActionEventDefinition<ZodObject<typeof ACTION_SUBJECT_SCHEMA.shape & Details>> {
  if (actions.has(definition.action)) {
    throw new Error(`Action '${definition.action}' has two log events`);
  }

  const schema = ACTION_SUBJECT_SCHEMA.extend(definition.details ?? ({} as Details));
  const defined = register({
    type: definition.type,
    category: "change" as const,
    subject: definition.subject,
    schema,
    security: definition.security ?? false,
    level: "info" as const,
    action: definition.action,
  });

  actions.set(definition.action, defined);

  return defined;
}

/** The log event of a stored action name, if the catalog defines one. */
export function actionEventOf(action: string): ActionEventDefinition | undefined {
  return actions.get(action);
}

/**
 * The action names of a group of action events, by the same keys, for a module's `<X>_ACTIONS`:
 * `NOTE_ACTIONS = actionNames(LOG_EVENTS.note)` gives `{ create: "note.create", … }`.
 */
export function actionNames<Group extends Record<string, { action: string }>>(
  group: Group,
): { readonly [Key in keyof Group]: Group[Key]["action"] } {
  return Object.fromEntries(Object.entries(group).map(([key, value]) => [key, value.action])) as {
    readonly [Key in keyof Group]: Group[Key]["action"];
  };
}

/** Every defined log event, for the catalog test and the documentation. */
export function logEventCatalog(): readonly LogEventDefinition[] {
  return [...catalog.values()];
}
