import { notifyAccountActivity } from "#core/events/adminChanges";
import { randomUUID } from "node:crypto";

import {
  assertCampaignWritable,
  assertSupportWritable,
  withSupportWrites,
  type CampaignWritesPort,
} from "#core/campaign/campaignWrites";
import type { FastifyBaseLogger } from "fastify";

import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { EventBus } from "#core/events/EventBus";
import { toHistoryChangedEvent } from "#core/history/events";
import { authorized, isAuthorization } from "#core/history/authorization";
import { uuidDto } from "#core/http/dto";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
  VersionConflictError,
} from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { logAction } from "#core/log/actionLog";
import {
  VALUE_KINDS,
  type ActionMeta,
  type ActionOutcome,
  type ActionScope,
  type ActionVerifier,
  type EntityVersionView,
  type FieldChangeItem,
  type FieldChangePage,
  type GetEntityVersionParams,
  type HistoryEvent,
  type HistoryPort,
  type ListFieldChangesParams,
  type TrackedEntity,
  type TrackedRow,
  type TrackedTable,
} from "#core/history/types";
import { isSysAdminRole } from "#core/permissions/roles";
import type {
  ChangeEventRow,
  ChangeFieldRow,
  EntityRef,
  HistoryRepository,
} from "#src/modules/history/domain/repository/HistoryRepository";
import {
  HistoryActionScope,
  allFieldRules,
  domainColumnsOf,
  fieldRuleOf,
  fromStoredValue,
} from "#src/modules/history/service/HistoryActionScope";
import { sameValue, toStoredValue } from "#src/modules/history/service/HistoryMerge";

const NOT_FOUND_MESSAGE = "Resource not found";

/** A check asked before the transaction that must hold again inside it, under its locks. */
type InTransactionCheck = (tx: AppDatabase) => Promise<void>;

/** What writing these rows needs: checks to repeat in the transaction, campaigns written as support. */
type WritableRows = { checks: InTransactionCheck[]; support: string[] };

export class HistoryService implements HistoryPort {
  private readonly entities = new Map<string, TrackedEntity>();
  private readonly verifiers: ActionVerifier[] = [];

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: HistoryRepository,
    private readonly logger: FastifyBaseLogger,
    private readonly eventBus: EventBus,
    /** Read-only campaigns (archived, over the owner's plan); set later by the campaigns module. */
    private readonly campaignWrites: () => CampaignWritesPort | undefined = () => undefined,
  ) {}

  register<T extends TrackedTable>(entity: TrackedEntity<T>): void {
    const erased = entity as unknown as TrackedEntity;

    if (this.entities.has(erased.type)) {
      throw new Error(`History entity '${erased.type}' is already registered`);
    }

    const declared = new Set(Object.keys(erased.fields));
    const columns = domainColumnsOf(this.repository.columnsOf(erased.table));
    const missing = columns.filter((column) => !declared.has(column));
    const unknown = [...declared].filter((field) => !columns.includes(field));

    if (missing.length > 0 || unknown.length > 0) {
      throw new Error(
        `History entity '${erased.type}' has unclassified columns [${missing.join(", ")}] ` +
          `or unknown fields [${unknown.join(", ")}]`,
      );
    }

    const allColumns = this.repository.columnsOf(erased.table);
    const clashing = Object.keys(erased.lists ?? {}).filter((field) => allColumns.includes(field));

    if (clashing.length > 0) {
      throw new Error(
        `History entity '${erased.type}' has lists named like columns [${clashing.join(", ")}]`,
      );
    }

    this.entities.set(erased.type, erased);
  }

  listEntities(): readonly TrackedEntity[] {
    return [...this.entities.values()];
  }

  registerVerifier(verifier: ActionVerifier): void {
    if (this.verifiers.some((existing) => existing.name === verifier.name)) {
      throw new Error(`Action verifier '${verifier.name}' is already registered`);
    }

    this.verifiers.push(verifier);
  }

  async runAction<R>(
    meta: ActionMeta<R>,
    work: (scope: ActionScope) => Promise<R>,
  ): Promise<R> {
    const { result, ...outcome } = await this.transactionManager.inTransaction((tx) =>
      this.runActionInTransaction(tx, meta, work),
    );

    await this.publish(outcome);

    return result;
  }

  async runActionInTransaction<R>(
    tx: AppDatabase,
    meta: ActionMeta<R>,
    work: (scope: ActionScope) => Promise<R>,
  ): Promise<{ result: R } & ActionOutcome> {
    return this.runInScope(tx, meta, (scope) => work(scope));
  }

  private async runInScope<R>(
    tx: AppDatabase,
    meta: ActionMeta<R>,
    work: (scope: HistoryActionScope) => Promise<R>,
  ): Promise<{
    result: R;
    events: HistoryEvent[];
    log?: NonNullable<ActionOutcome["log"]>;
    domainEvents: DomainEvent[];
  }> {
    const { actorId } = meta.context;

    if (actorId !== null && !uuidDto.safeParse(actorId).success) {
      throw new UnauthenticatedError("Valid actor identity required");
    }

    const authorization = await meta.authorize(tx);

    if (!isAuthorization(authorization)) {
      throw new Error(`Action '${meta.action}' returned no authorization`);
    }

    const actionId = randomUUID();

    if (meta.idempotency && actorId) {
      const earlier = await this.repository.claimIdempotencyKey(tx, {
        actorId,
        key: meta.idempotency.key,
        actionId,
      });

      if (earlier) {
        return {
          result: await meta.idempotency.onReplay(earlier),
          events: [],
          domainEvents: [],
        };
      }
    }

    const scope = new HistoryActionScope(tx, this.repository, actionId, meta);
    const result = await work(scope);

    // Once, after every write of the action and before the commit; see `ActionVerifier`.
    if (scope.touched.length > 0) {
      for (const verifier of this.verifiers) {
        await verifier.verify(scope.touched, tx, meta.context);
      }
    }

    const { events } = scope;

    // Durable handlers get their events through the outbox, written with the change itself.
    const occurredAt = new Date();
    await this.eventBus.record(tx, [
      ...events.map((event) => toHistoryChangedEvent(event, occurredAt)),
      ...scope.domainEvents,
    ]);
    // The admin website's account activity: the actor, accounts changed, campaigns changed as support.
    await notifyAccountActivity(
      tx,
      [actorId, ...events.filter((event) => event.entityType === "user").map((event) => event.entityId)],
      meta.context.supportWrites ?? [],
    );

    return {
      result,
      log: {
        action: meta.action,
        actionId,
        actorId,
        ...(scope.details ? { details: scope.details } : {}),
      },
      domainEvents: scope.domainEvents,
      events,
    };
  }

  /** See `HistoryPort.publish`; handlers can't undo the change. */
  async publish({ events, log, domainEvents = [] }: ActionOutcome): Promise<void> {
    if (log) logAction({ ...log, events }, this.logger);

    const occurredAt = new Date();

    await this.eventBus.publish([
      ...events.map((event) => toHistoryChangedEvent(event, occurredAt)),
      ...domainEvents,
    ]);
  }

  /** Unknown types, deleted rows and rows the actor may not see give the same answer. */
  private async loadReadable(
    context: RequestContext,
    entityType: string,
    entityId: string,
  ): Promise<{ entity: TrackedEntity; row: TrackedRow }> {
    const entity = this.entities.get(entityType);

    if (!entity) {
      throw new NotFoundError(NOT_FOUND_MESSAGE);
    }

    const row = await this.repository.findRow(this.db, entity.table, entityId);

    if (!row || !(await this.canRead(context, entity, row, this.db))) {
      throw new NotFoundError(NOT_FOUND_MESSAGE);
    }

    return { entity, row };
  }

  /**
   * Undo and restore change content like any write, so a read-only campaign refuses them (409);
   * asked before the transaction, because the owner's plan comes from another connection. Rows
   * the user can't read are a 404 first, so the answer tells strangers nothing. Returns the checks
   * to repeat inside the transaction (`InTransactionCheck`).
   */
  private async assertCampaignsWritable(
    context: RequestContext,
    events: ReadonlyArray<Pick<ChangeEventRow, "entityType" | "entityId">>,
  ): Promise<WritableRows> {
    if (!this.campaignWrites()) {
      return { checks: [], support: [] };
    }

    const rows = [];

    for (const event of events) {
      rows.push(await this.loadReadable(context, event.entityType, event.entityId));
    }

    return this.assertWritableRows(context, rows);
  }

  private async assertWritableRows(
    context: RequestContext,
    rows: ReadonlyArray<{ entity: TrackedEntity; row: TrackedRow }>,
  ): Promise<WritableRows> {
    const port = this.campaignWrites();
    const checks: InTransactionCheck[] = [];
    const support: string[] = [];

    if (!port) {
      return { checks, support };
    }

    for (const { entity, row } of rows) {
      const campaignId = entity.campaignId?.(row) ?? null;

      if (!campaignId) {
        continue;
      }

      // The campaign row itself of an archived campaign: undoing its archiving brings it back,
      // which needs a place in the owner's plan (its own rules refuse every other change).
      if (row.id === campaignId && (await port.readOnlyOf(campaignId)) === "ARCHIVED") {
        const check = await port.placeToRestore(campaignId);
        if (check) checks.push(check);
      } else {
        await assertCampaignWritable(port, campaignId);
      }
      // An administrator's support view changes nothing until unlocked, undoing included.
      if (await assertSupportWritable(port, campaignId, context)) support.push(campaignId);
    }

    return { checks, support };
  }

  private async canRead(
    context: RequestContext,
    entity: TrackedEntity,
    row: TrackedRow,
    db: AppDatabase,
  ): Promise<boolean> {
    return (await this.passesAsAdmin(context, entity, row, db)) || (await entity.access.read(context, row, db));
  }

  /** Administrators pass every check, except for rows private to somebody else. */
  private async passesAsAdmin(
    context: RequestContext,
    entity: TrackedEntity,
    row: TrackedRow,
    db: AppDatabase,
  ): Promise<boolean> {
    return isSysAdminRole(context.systemRole) && !((await entity.access.hiddenFrom?.(context, row, db)) ?? false);
  }

  private async canReadField(
    context: RequestContext,
    entity: TrackedEntity,
    row: TrackedRow,
    field: string,
  ): Promise<boolean> {
    return (
      (await this.passesAsAdmin(context, entity, row, this.db)) ||
      ((await entity.access.readField?.(context, row, field, this.db)) ?? true)
    );
  }

  deleteCampaignHistory(tx: AppDatabase, campaignId: string): Promise<void> {
    return this.repository.deleteCampaignHistory(tx, campaignId);
  }

  deleteHistoryOf(tx: AppDatabase, entityType: string, entityIds: readonly string[]): Promise<void> {
    return this.repository.deleteHistoryOf(tx, entityType, entityIds);
  }

  listRecentAssetsOf(db: AppDatabase, actorId: string, campaignIds: readonly string[], limit: number) {
    return this.repository.listRecentAssetsOf(db, actorId, campaignIds, limit);
  }

  latestAssetSequences(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, number>> {
    return this.repository.latestAssetSequences(db, assetIds);
  }

  assetFieldsChangedAfter(
    db: AppDatabase,
    after: ReadonlyMap<string, number>,
  ): Promise<Map<string, { entityType: string; field: string }[]>> {
    return this.repository.assetFieldsChangedAfter(db, after);
  }

  async listFieldChanges(
    context: RequestContext,
    params: ListFieldChangesParams,
  ): Promise<FieldChangePage> {
    const { entity } = await this.loadReadable(context, params.entityType, params.entityId);

    if (params.field && !fieldRuleOf(entity, params.field)) {
      throw new NotFoundError(NOT_FOUND_MESSAGE);
    }

    const scope = {
      entityType: params.entityType,
      entityId: params.entityId,
      ...(params.field ? { field: params.field } : {}),
      ...(params.includeChildren ? { includeChildren: true } : {}),
    };
    const rows = await this.repository.listFieldChanges(this.db, {
      ...scope,
      limit: params.limit + 1,
      ...(params.before !== undefined ? { before: params.before } : {}),
    });
    let page = rows.slice(0, params.limit);
    const boundarySeq = page.at(-1)?.event.seq;

    // The cursor is an event's `seq`, so a page never ends inside an event: the next page starts
    // below it, and the rest of the event's fields would be lost. The page takes them all.
    if (boundarySeq !== undefined && rows[params.limit]?.event.seq === boundarySeq) {
      const boundary = await this.repository.listFieldChanges(this.db, {
        ...scope,
        limit: Number.MAX_SAFE_INTEGER,
        atSeq: boundarySeq,
      });
      page = [...page.filter(({ event }) => event.seq !== boundarySeq), ...boundary];
    }

    const revertible = await this.revertibleActions(page.map(({ event }) => event.actionId));
    const data: FieldChangeItem[] = [];
    const visibleRows = new Map<string, { entity: TrackedEntity; row: TrackedRow } | null>();

    for (const { event, change } of page) {
      const key = `${event.entityType}:${event.entityId}`;
      let owner = visibleRows.get(key);

      if (owner === undefined) {
        owner = await this.loadVisibleOwner(context, event);
        visibleRows.set(key, owner);
      }

      if (
        owner &&
        (await this.canReadField(context, owner.entity, owner.row, change.field))
      ) {
        data.push(toFieldChangeItem(event, change, revertible.has(event.actionId)));
      }
    }

    return {
      data,
      nextBefore:
        rows.length > params.limit ? (page[page.length - 1]?.event.seq ?? null) : null,
    };
  }

  /**
   * The actions among these that `revertAction` would undo as far as their changes go: the same
   * technical rules as `assertRevertAllowed` over every row of the action (rights are the caller's).
   */
  private async revertibleActions(actionIds: readonly string[]): Promise<Set<string>> {
    const ids = [...new Set(actionIds)];
    const blocked = new Set<string>();

    for (const item of await this.repository.listFieldsOfActions(this.db, ids)) {
      const entity = this.entities.get(item.entityType);

      if (
        !item.revertible ||
        item.action === "history.revert" ||
        item.isBaseline ||
        !entity ||
        !isRevertibleField(entity, item.field)
      ) {
        blocked.add(item.actionId);
      }
    }

    return new Set(ids.filter((id) => !blocked.has(id)));
  }

  /** Rights are checked per entity, also for children in a combined view. */
  private async loadVisibleOwner(
    context: RequestContext,
    event: ChangeEventRow,
  ): Promise<{ entity: TrackedEntity; row: TrackedRow } | null> {
    const entity = this.entities.get(event.entityType);

    if (!entity) {
      return null;
    }

    const row = await this.repository.findRow(this.db, entity.table, event.entityId);

    return row && (await this.canRead(context, entity, row, this.db)) ? { entity, row } : null;
  }

  async getVersion(
    context: RequestContext,
    params: GetEntityVersionParams,
  ): Promise<EntityVersionView> {
    const { entity, row } = await this.loadReadable(context, params.entityType, params.entityId);

    if (params.version < 1 || params.version > row.version) {
      throw new NotFoundError(NOT_FOUND_MESSAGE);
    }

    const values: Record<string, unknown> = {};
    const incomplete: string[] = [];
    const readable: string[] = [];

    for (const [field, rule] of allFieldRules(entity)) {
      if (
        VALUE_KINDS.includes(rule.kind) &&
        (await this.canReadField(context, entity, row, field))
      ) {
        readable.push(field);
      }
    }

    const states = await this.valuesAt(
      entity,
      this.db,
      { entityType: params.entityType, entityId: params.entityId },
      readable,
      params.version,
    );

    for (const [field, state] of states) {
      if (state.known) {
        values[field] = state.value;
      } else {
        incomplete.push(field);
      }
    }

    return {
      entityType: params.entityType,
      entityId: params.entityId,
      version: params.version,
      values,
      incomplete,
    };
  }

  /**
   * Undoes one event as a new action. `fields` limits it to some fields; it can only be limited
   * further, never widened.
   */
  async revertEvent(
    context: RequestContext,
    eventId: string,
    options: { fields?: readonly string[]; reason?: string | null },
  ): Promise<{ actionId: string }> {
    const event = await this.repository.findEvent(this.db, eventId);
    const entity = event ? this.entities.get(event.entityType) : undefined;

    if (!event || !entity) {
      throw new NotFoundError(NOT_FOUND_MESSAGE);
    }

    const { checks, support } = await this.assertCampaignsWritable(context, [event]);
    context = withSupportWrites(context, support);

    return this.runRevert(context, options.reason ?? null, checks, async (scope) => {
      await this.revertOneEvent(context, scope, entity, event, options.fields);
    });
  }

  /** Undoes a whole action; a single missing right rejects all of it. */
  async revertAction(
    context: RequestContext,
    actionId: string,
    options: { reason?: string | null },
  ): Promise<{ actionId: string }> {
    const events = await this.repository.listEventsOfAction(this.db, actionId);

    if (events.length === 0) {
      throw new NotFoundError(NOT_FOUND_MESSAGE);
    }

    const { checks, support } = await this.assertCampaignsWritable(context, events);
    context = withSupportWrites(context, support);

    return this.runRevert(context, options.reason ?? null, checks, async (scope) => {
      // Sorted by the query, so parallel actions lock rows in the same order.
      for (const event of events) {
        const entity = this.entities.get(event.entityType);

        if (!entity) {
          throw new NotFoundError(NOT_FOUND_MESSAGE);
        }

        await this.revertOneEvent(context, scope, entity, event, undefined);
      }
    });
  }

  private async runRevert(
    context: RequestContext,
    reason: string | null,
    checks: readonly InTransactionCheck[],
    work: (scope: HistoryActionScope) => Promise<void>,
  ): Promise<{ actionId: string }> {
    const { result, ...outcome } = await withOldValueConflicts(() =>
      this.transactionManager.inTransaction((tx) =>
        this.runInScope(
          tx,
          { action: "history.revert", context, reason, authorize: checkedPerRow },
          async (scope) => {
            for (const check of checks) await check(tx);
            await work(scope);

            return { actionId: scope.actionId };
          },
        ),
      ),
    );

    await this.publish(outcome);

    return result;
  }

  private async revertOneEvent(
    context: RequestContext,
    scope: HistoryActionScope,
    entity: TrackedEntity,
    event: ChangeEventRow,
    onlyFields: readonly string[] | undefined,
  ): Promise<void> {
    const { tx } = scope;

    await scope.changeInternal(
      entity,
      event.entityId,
      async (current) => {
        const row = current as TrackedRow;

        if (!(await this.canRead(context, entity, row, tx))) {
          throw new NotFoundError(NOT_FOUND_MESSAGE);
        }

        const stored = await this.repository.listFieldsOfEvent(tx, event.id);
        const fields = selectFields(stored, onlyFields);

        await this.assertRevertAllowed(context, entity, row, event, fields, tx);

        return this.buildRevert(entity, row, event, fields, tx);
      },
      { revertsEventId: event.id },
    );
  }

  private async assertRevertAllowed(
    context: RequestContext,
    entity: TrackedEntity,
    row: TrackedRow,
    event: ChangeEventRow,
    fields: readonly ChangeFieldRow[],
    tx: AppDatabase,
  ): Promise<void> {
    // An undo is final: what it undid is changed again directly, not by undoing the undo. Checked
    // before the rights: whoever gets here reads the history, and the answer is the same for all.
    if (!event.revertible || event.action === "history.revert") {
      throw new ConflictError("This action cannot be undone");
    }

    const names = fields.map((item) => item.field);
    const allowed =
      (await this.passesAsAdmin(context, entity, row, tx)) ||
      ((await entity.access.revert?.(
        context,
        row,
        { actorId: event.actorId, action: event.action, fields: names },
        tx,
      )) ??
        false);

    if (!allowed) {
      throw new ForbiddenError("Insufficient permissions");
    }

    const blocked = fields
      .filter((item) => item.isBaseline || !isRevertibleField(entity, item.field))
      .map((item) => item.field);

    if (blocked.length > 0) {
      throw new ConflictError("These changes cannot be undone", { fields: blocked });
    }

    const undone = await this.repository.listRevertedFields(tx, event.id);
    const repeated = names.filter((name) => undone.includes(name));

    if (repeated.length > 0) {
      throw new ConflictError("These changes were already undone", { fields: repeated });
    }
  }

  private async buildRevert(
    entity: TrackedEntity,
    row: TrackedRow,
    event: ChangeEventRow,
    fields: readonly ChangeFieldRow[],
    tx: AppDatabase,
  ) {
    const set: Record<string, unknown> = {};
    const inc: Record<string, number> = {};
    const ref = { entityType: event.entityType, entityId: event.entityId };
    const restored: string[] = [];

    for (const item of fields) {
      if (item.kind === "counter" && item.delta !== null) {
        inc[item.field] = -item.delta;
        continue;
      }

      if (item.kind !== "position" && !sameValue(row[item.field], item.newValue)) {
        throw new VersionConflictError("The content was changed by someone else", {
          currentVersion: row.version,
          conflicts: [{ field: item.field }],
        });
      }

      restored.push(item.field);
    }

    // Every field of an event carries the event's version.
    const previous = await this.valuesAt(entity, tx, ref, restored, event.entityVersion - 1);
    const gone = [...previous].filter(([, state]) => !state.known).map(([field]) => field);

    if (gone.length > 0) {
      throw new ConflictError("The previous value is no longer available", { fields: gone });
    }

    for (const [field, state] of previous) {
      if (state.known) {
        set[field] = fromStoredValue(entity, field, state.value);
      }
    }

    assertBaseSchema(entity, set);

    return { set, inc };
  }

  /** Sets all revertible fields to their value at a version, as a new action. */
  async restoreVersion(
    context: RequestContext,
    params: GetEntityVersionParams & { reason?: string | null },
  ): Promise<{ actionId: string }> {
    const { entity, row } = await this.loadReadable(context, params.entityType, params.entityId);

    const { checks, support } = await this.assertWritableRows(context, [{ entity, row }]);
    context = withSupportWrites(context, support);

    const { result, ...outcome } = await withOldValueConflicts(() =>
      this.transactionManager.inTransaction((tx) =>
        this.runInScope(
          tx,
          {
            action: "history.restore",
            context,
            reason: params.reason ?? null,
            authorize: checkedPerRow,
          },
          async (scope) => {
            for (const check of checks) await check(tx);
            await scope.changeInternal(
              entity,
              params.entityId,
              async (current) => {
                const row = current as TrackedRow;
                const allowed =
                  (await this.passesAsAdmin(context, entity, row, tx)) ||
                  ((await entity.access.restore?.(context, row, tx)) ?? false);

                if (!allowed) {
                  throw new ForbiddenError("Insufficient permissions");
                }

                if (params.version < 1 || params.version > row.version) {
                  throw new NotFoundError(NOT_FOUND_MESSAGE);
                }

                const set = await this.loadRestoreValues(entity, params, tx);

                assertBaseSchema(entity, set);

                return { set };
              },
              { restoredFromVersion: params.version },
            );

            return { actionId: scope.actionId };
          },
        ),
      ),
    );

    await this.publish(outcome);

    return result;
  }

  /** The fields' values at a version; a column added later was empty before its first entry (`addedLater`). */
  private async valuesAt(entity: TrackedEntity, db: AppDatabase, ref: EntityRef, fields: readonly string[], version: number) {
    const states = await this.repository.findValuesAt(db, ref, fields, version);

    for (const [field, state] of states) {
      const rule = fieldRuleOf(entity, field);

      if (!state.known && !state.trimmed && rule?.kind === "value" && rule.addedLater) {
        states.set(field, { known: true, value: null });
      }
    }

    return states;
  }

  private async loadRestoreValues(
    entity: TrackedEntity,
    params: GetEntityVersionParams,
    tx: AppDatabase,
  ): Promise<Record<string, unknown>> {
    const set: Record<string, unknown> = {};
    const incomplete: string[] = [];

    const states = await this.valuesAt(
      entity,
      tx,
      { entityType: params.entityType, entityId: params.entityId },
      allFieldRules(entity)
        .map(([field]) => field)
        .filter((field) => isRevertibleField(entity, field)),
      params.version,
    );

    for (const [field, state] of states) {
      if (state.known) {
        set[field] = fromStoredValue(entity, field, state.value);
      } else {
        incomplete.push(field);
      }
    }

    if (incomplete.length > 0) {
      throw new ConflictError("This version is no longer complete", { fields: incomplete });
    }

    return set;
  }
}

/** Revert and restore check `access` on the locked row, because the rows are only known there. */
const checkedPerRow = async () => authorized();

const CONSTRAINT_VIOLATION_CODES: readonly unknown[] = ["23505", "23503", "23514"];

function isConstraintViolation(error: unknown): boolean {
  let current = error;

  while (typeof current === "object" && current !== null) {
    const { code, cause } = current as { code?: unknown; cause?: unknown };

    if (CONSTRAINT_VIOLATION_CODES.includes(code)) {
      return true;
    }

    current = cause;
  }

  return false;
}

/** An old value can clash with today's data, such as a slug that is taken by now. */
async function withOldValueConflicts<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isConstraintViolation(error)) {
      throw new ConflictError("The old value is no longer valid");
    }

    throw error;
  }
}

function selectFields(
  stored: readonly ChangeFieldRow[],
  onlyFields: readonly string[] | undefined,
): ChangeFieldRow[] {
  if (!onlyFields) {
    return [...stored];
  }

  const selected = stored.filter((item) => onlyFields.includes(item.field));

  if (selected.length !== onlyFields.length) {
    throw new NotFoundError(NOT_FOUND_MESSAGE);
  }

  return selected;
}

function isRevertibleField(entity: TrackedEntity, field: string): boolean {
  const rule = fieldRuleOf(entity, field);

  if (!rule || !VALUE_KINDS.includes(rule.kind)) {
    return false;
  }

  return !("revertible" in rule) || rule.revertible !== false;
}

/** Old values must still satisfy today's input rules before they are written back. */
function assertBaseSchema(entity: TrackedEntity, values: Record<string, unknown>): void {
  if (!entity.baseSchema) {
    return;
  }

  const known = entity.baseSchema.shape;
  const fields = Object.keys(values).filter((field) => field in known);

  if (fields.length === 0) {
    return;
  }

  const stored = Object.fromEntries(
    fields.map((field) => [field, toStoredValue(values[field])]),
  );
  const mask = Object.fromEntries(fields.map((field) => [field, true]));

  try {
    entity.baseSchema.pick(mask as never).parse(stored);
  } catch (error) {
    throw new ConflictError("The old value is no longer valid", undefined, { cause: error });
  }
}

function toFieldChangeItem(event: ChangeEventRow, change: ChangeFieldRow, actionRevertible: boolean): FieldChangeItem {
  return {
    seq: event.seq,
    eventId: event.id,
    actionId: event.actionId,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    version: event.entityVersion,
    field: change.field,
    kind: change.kind,
    value: change.newValue,
    delta: change.delta,
    redacted: change.kind === "account" || change.kind === "secret",
    isBaseline: change.isBaseline,
    actionRevertible,
    actorId: event.actorId,
    reason: event.reason,
    revertsEventId: event.revertsEventId,
    restoredFromVersion: event.restoredFromVersion,
    createdAt: event.createdAt.toISOString(),
    lastChangedAt: change.lastChangedAt.toISOString(),
  };
}
