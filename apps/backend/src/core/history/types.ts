import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";

import type { AppDatabase } from "#core/db/pool";
import type { DomainEvent, EmittedEvent } from "#core/events/DomainEvent";
import type { Authorization } from "#core/history/authorization";
import type { RequestContext } from "#core/http/requestContext";

/** Number of stored changes per field for each history level. */
export const HISTORY_LIMITS = {
  minimal: 5,
  low: 20,
  standard: 50,
  high: 200,
} as const;

type HistoryLimit = keyof typeof HISTORY_LIMITS;

export const DEFAULT_HISTORY_LIMIT: HistoryLimit = "standard";

/** Account fields never store values and use a fixed level, independent of the default. */
export const ACCOUNT_HISTORY_LIMIT: HistoryLimit = "minimal";

/** Columns from `baseColumns()`; the history handles them itself. */
export const BASE_COLUMN_KEYS = [
  "id",
  "version",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "createdBy",
  "updatedBy",
] as const;

type BaseColumnKey = (typeof BASE_COLUMN_KEYS)[number];

export type TrackedTable = AnyPgTable & {
  id: AnyPgColumn;
  version: AnyPgColumn;
  updatedAt: AnyPgColumn;
  updatedBy: AnyPgColumn;
  deletedAt: AnyPgColumn;
};

export type TrackedRow = Record<string, unknown> & {
  id: string;
  version: number;
  deletedAt: Date | null;
};

type RuleOptions = { history?: HistoryLimit };

export type ValueFieldRule = RuleOptions & {
  kind: "value";
  revertible?: boolean;
  /**
   * A nullable column added once rows already had a history, empty in all of them: where the
   * history never recorded a value, it was `null`. Not for columns a migration filled.
   */
  addedLater?: boolean;
};

export type CounterFieldRule = RuleOptions & {
  kind: "counter";
  revertible?: boolean;
  min?: number;
  max?: number | ((row: never) => number);
};

export type PositionFieldRule = RuleOptions & { kind: "position"; revertible?: boolean };
export type AccountFieldRule = { kind: "account" };
export type SecretFieldRule = RuleOptions & { kind: "secret" };
export type IgnoreFieldRule = { kind: "ignore" };

/**
 * A list stored in a link table, tracked as one field of the entity. The history keeps the whole
 * sorted list, so comparing, undoing and restoring work as for a single value.
 */
export type ListFieldRule = RuleOptions & {
  kind: "list";
  revertible?: boolean;
  load(db: AppDatabase, id: string): Promise<string[]>;
  save(db: AppDatabase, id: string, values: readonly string[], actorId: string): Promise<void>;
};

type ColumnFieldRule =
  | ValueFieldRule
  | CounterFieldRule
  | PositionFieldRule
  | AccountFieldRule
  | SecretFieldRule
  | IgnoreFieldRule;

export type FieldRule = ColumnFieldRule | ListFieldRule;

type FieldKind = FieldRule["kind"];

/** Kinds that keep a readable value in the history. */
export const VALUE_KINDS: readonly FieldKind[] = ["value", "counter", "position", "list"];

/** Change data handed to `access.revert`. */
type RevertRequestInfo = {
  actorId: string | null;
  action: string;
  fields: readonly string[];
};

/**
 * Row-level rights of a tracked entity. Route permissions only check the system role, so this
 * decides who may see or undo what. System administrators bypass it; a missing `revert` or
 * `restore` denies everyone else.
 */
export type HistoryAccess<Row = TrackedRow> = {
  read(context: RequestContext, row: Row, db: AppDatabase): boolean | Promise<boolean>;
  readField?(
    context: RequestContext,
    row: Row,
    field: string,
    db: AppDatabase,
  ): boolean | Promise<boolean>;
  revert?(
    context: RequestContext,
    row: Row,
    change: RevertRequestInfo,
    db: AppDatabase,
  ): boolean | Promise<boolean>;
  restore?(context: RequestContext, row: Row, db: AppDatabase): boolean | Promise<boolean>;
  /**
   * The row is private to somebody else (a private note): nobody else gets its history, system
   * administrators included, who otherwise pass every check.
   */
  hiddenFrom?(context: RequestContext, row: Row, db: AppDatabase): boolean | Promise<boolean>;
};

export type TrackedEntity<T extends TrackedTable = TrackedTable> = {
  type: string;
  table: T;
  /** Every non-base column must be classified, so a new column cannot be stored by accident. */
  fields: Record<Exclude<keyof T["$inferSelect"] & string, BaseColumnKey>, ColumnFieldRule>;
  /** Fields without a column of their own. Their values are passed to `build` and `validate`. */
  lists?: Record<string, ListFieldRule>;
  access: HistoryAccess<T["$inferSelect"]>;
  history?: { limit?: HistoryLimit };
  /** Fields that only make sense together count as one unit in conflict checks. */
  groups?: readonly (readonly string[])[];
  campaignId?(row: T["$inferSelect"]): string | null;
  root?(row: T["$inferSelect"]): { type: string; id: string } | null;
  /**
   * A finer type of the row for listeners of its events (`HistoryEvent.kind`): the content type of
   * an asset row, so a module hears about its own content whichever action changed it.
   */
  kind?(row: T["$inferSelect"]): string | null;
  /**
   * Whether the row is part of the content of its root (a class row of its asset), so that a
   * change of it has the root's content checked again at the end of the action. False for rows that
   * only hang off the root, such as links and attached media. Defaults to true when there is a
   * root.
   */
  contentOfRoot?: boolean;
  /** Rules across fields; throws an AppError when the merged state is invalid. */
  validate?(
    next: T["$inferSelect"] & Record<string, unknown>,
    current: T["$inferSelect"] & Record<string, unknown>,
  ): void;
  /**
   * Rules that need the database. Runs for every change, also when undoing and restoring, with the
   * row locked, after the row and its lists are written: reads through `db` see the new state of
   * this entity (other entities of the same action may not be written yet). Only use `db`; throws an
   * AppError to reject the change, which rolls back the whole action.
   */
  guard?(
    next: T["$inferSelect"] & Record<string, unknown>,
    current: T["$inferSelect"] & Record<string, unknown>,
    db: AppDatabase,
  ): Promise<void>;
  /** Base DTO used to check old values again before they are written back. */
  baseSchema?: {
    shape: Record<string, unknown>;
    pick(mask: never): { parse(value: unknown): unknown };
  };
};

export type EntityChangeInput = {
  set?: Record<string, unknown>;
  inc?: Record<string, number>;
  /** The version the client started from; enables the field-level comparison. */
  baseVersion?: number;
};

export type ChangeResult<Row> = {
  row: Row;
  /** False when nothing changed; no entry and no new version were written. */
  changed: boolean;
  /** Fields the client sent unchanged while somebody else changed them; their value stayed. */
  merged: string[];
};

/** A value at an old version; unknown when the history does not reach back that far. */
export type StoredFieldValue = { known: true; value: unknown } | { known: false };

export type ActionScope = {
  readonly actionId: string;
  /** Who runs the action; checks at its end name only what this actor may read. */
  readonly context: RequestContext;
  /** Transaction of this action, for reads and link tables. Tracked rows only change through the scope. */
  readonly tx: AppDatabase;
  valueAt<T extends TrackedTable>(
    entity: TrackedEntity<T>,
    id: string,
    field: string,
    version: number,
  ): Promise<StoredFieldValue>;
  create<T extends TrackedTable>(
    entity: TrackedEntity<T>,
    values: Record<string, unknown>,
  ): Promise<T["$inferSelect"]>;
  change<T extends TrackedTable>(
    entity: TrackedEntity<T>,
    id: string,
    build: (
      current: T["$inferSelect"] & Record<string, unknown>,
    ) => EntityChangeInput | Promise<EntityChangeInput>,
  ): Promise<ChangeResult<T["$inferSelect"]>>;
  softDelete<T extends TrackedTable>(
    entity: TrackedEntity<T>,
    id: string,
  ): Promise<T["$inferSelect"]>;
  /**
   * A domain event of this action, published after the commit together with the history events
   * (`history.<entityType>.changed`). A rolled back action publishes nothing.
   */
  emit(event: EmittedEvent): void;
  /**
   * What the action's log line says beyond its main row (a role before and after), as far as its
   * type in the catalog allows (`details` of `defineActionEvent`). Ids, enums and numbers only.
   */
  describe(details: Readonly<Record<string, unknown>>): void;
};

export type ActionMeta<R> = {
  action: string;
  context: RequestContext;
  /**
   * Rights check for this action. Runs first in the transaction, before an idempotency key is
   * read, so a repeated request is checked as well. Throw to deny.
   */
  authorize(db: AppDatabase): Promise<Authorization>;
  reason?: string | null;
  /** False for actions with side effects outside the database, such as an email. */
  revertible?: boolean;
  idempotency?: {
    key: string;
    onReplay(actionId: string): Promise<R>;
  };
};

/** Published after the commit. Contains no values, so hidden fields cannot leak through it. */
export type HistoryEvent = {
  eventId: string;
  actionId: string;
  action: string;
  entityType: string;
  entityId: string;
  entityVersion: number;
  campaignId: string | null;
  actorId: string | null;
  fields: string[];
  /** The row's finer type (`TrackedEntityDefinition.kind`), e.g. the content type of an asset; null without one. */
  kind: string | null;
  /** What happened to the row: created, changed, (soft) deleted, or a change undone or a version restored. */
  change: HistoryChange;
};

export type HistoryChange = "created" | "updated" | "deleted" | "reverted" | "restored";

/** What the log line of an action needs besides its history events. */
type ActionLog = {
  action: string;
  actionId: string;
  actorId: string | null;
  /** Added with `scope.describe`. */
  details?: Readonly<Record<string, unknown>>;
};

/** What a committed action hands to `publish`. */
export type ActionOutcome = {
  events: readonly HistoryEvent[];
  /** The action's log line, written by `publish` (`#core/log/actionLog`); absent for a repeated request. */
  log?: ActionLog;
  /** Emitted through `scope.emit`. */
  domainEvents?: readonly DomainEvent[];
};

export type FieldChangeItem = {
  seq: number;
  eventId: string;
  actionId: string;
  action: string;
  entityType: string;
  entityId: string;
  version: number;
  field: string;
  kind: string;
  value: unknown;
  delta: number | null;
  redacted: boolean;
  isBaseline: boolean;
  /**
   * Whether the whole action this change belongs to can be undone as far as its changes go (rights
   * aside): no row of it was only created, no field of it is kept from undoing, it is no undo itself.
   * Covers rows of the action outside the history that was asked for.
   */
  actionRevertible: boolean;
  actorId: string | null;
  reason: string | null;
  revertsEventId: string | null;
  restoredFromVersion: number | null;
  createdAt: string;
  lastChangedAt: string;
};

export type FieldChangePage = {
  data: FieldChangeItem[];
  nextBefore: number | null;
};

export type EntityVersionView = {
  entityType: string;
  entityId: string;
  version: number;
  values: Record<string, unknown>;
  /** Fields whose value at this version is no longer available. */
  incomplete: string[];
};

export type ListFieldChangesParams = {
  entityType: string;
  entityId: string;
  field?: string;
  limit: number;
  before?: number;
  includeChildren?: boolean;
};

export type GetEntityVersionParams = {
  entityType: string;
  entityId: string;
  version: number;
};

/** A row an action created or changed, with the root it belongs to (e.g. its asset). */
export type TouchedEntity = {
  entityType: string;
  entityId: string;
  root: { type: string; id: string } | null;
  /** Whether the row is part of its root's content, see `TrackedEntity.contentOfRoot`. */
  contentOfRoot: boolean;
  /** Created by the action, or else the fields it changed (lists included). */
  created: boolean;
  fields: readonly string[];
};

/**
 * Checks what an action changed, once at its end: after all its writes, before the commit, in its
 * transaction. Rules that span several rows belong here instead of into a `guard`, because a guard
 * only sees its own row and runs while the other rows of the action may not be written yet. Throws
 * an AppError to reject the whole action. Runs for every action, undoing and restoring included.
 */
export type ActionVerifier = {
  name: string;
  /** `context` is the action's actor: a refusal names only what it may read. */
  verify(touched: readonly TouchedEntity[], db: AppDatabase, context: RequestContext): Promise<void>;
};

/** Public port of the history module, available as `container.ports.history`. */
export type HistoryPort = {
  register<T extends TrackedTable>(entity: TrackedEntity<T>): void;
  registerVerifier(verifier: ActionVerifier): void;
  /** Everything registered so far, so tests can check that nothing is forgotten. */
  listEntities(): readonly TrackedEntity[];
  runAction<R>(meta: ActionMeta<R>, work: (scope: ActionScope) => Promise<R>): Promise<R>;
  /** For modules that already hold a transaction; call `publish` after their commit. */
  runActionInTransaction<R>(
    tx: AppDatabase,
    meta: ActionMeta<R>,
    work: (scope: ActionScope) => Promise<R>,
  ): Promise<{ result: R } & ActionOutcome>;
  /**
   * After the commit: writes the action's log line and hands the history events (as
   * `history.<entityType>.changed`) and the emitted events to the event bus.
   */
  publish(outcome: ActionOutcome): Promise<void>;
  listFieldChanges(
    context: RequestContext,
    params: ListFieldChangesParams,
  ): Promise<FieldChangePage>;
  getVersion(context: RequestContext, params: GetEntityVersionParams): Promise<EntityVersionView>;
  /** Deletes the whole history of a campaign that is deleted for good, inside that transaction. */
  deleteCampaignHistory(tx: AppDatabase, campaignId: string): Promise<void>;
  /**
   * Deletes the history of rows deleted for good outside a campaign purge (an account's content in
   * other campaigns, the account itself): the entries of these entities and of rows rooted in them.
   */
  deleteHistoryOf(tx: AppDatabase, entityType: string, entityIds: readonly string[]): Promise<void>;
  /**
   * The newest entry (`seq`) of each asset's history, its own row and the rows hanging off it;
   * assets without history are left out. No rights check: for bookkeeping of other modules.
   */
  latestAssetSequences(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, number>>;
  /**
   * The assets an account changed in the given campaigns (own row or rows hanging off it), the
   * most recently changed first. No rights check: the caller reads them by its own rule.
   */
  listRecentAssetsOf(
    db: AppDatabase,
    actorId: string,
    campaignIds: readonly string[],
    limit: number,
  ): Promise<Array<{ assetId: string; campaignId: string; changedAt: Date }>>;
  /** Fields changed in each asset's history after the given `seq`; assets without such changes are left out. */
  assetFieldsChangedAfter(
    db: AppDatabase,
    after: ReadonlyMap<string, number>,
  ): Promise<Map<string, { entityType: string; field: string }[]>>;
};
