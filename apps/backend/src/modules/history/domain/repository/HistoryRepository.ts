import {
  and,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  notExists,
  or,
  sql,
} from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import type { TrackedRow, TrackedTable } from "#core/history/types";
import {
  entityChangeEvents,
  entityChangeFields,
  entityHistoryHorizons,
  historyIdempotencyKeys,
} from "#src/modules/history/domain/entities/HistoryTable";

export type ChangeEventRow = typeof entityChangeEvents.$inferSelect;
export type ChangeFieldRow = typeof entityChangeFields.$inferSelect;
type ChangeEventInsert = typeof entityChangeEvents.$inferInsert;
export type ChangeFieldInsert = Omit<
  typeof entityChangeFields.$inferInsert,
  "eventId" | "entityType" | "entityId" | "entityVersion"
>;

export type EntityRef = { entityType: string; entityId: string };

/** `trimmed`: the value is unknown because older entries were removed, else it was never recorded. */
type FieldValueAt = { known: true; value: unknown } | { known: false; trimmed?: boolean };

/** Keep this many entries beyond the limit before deleting, so not every write has to delete. */
export const TRIM_BUFFER = 20;

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export class HistoryRepository {
  /**
   * Deletes every entry of a campaign that is deleted for good, with the trim marks of its
   * entities. Entries of a campaign always carry its id (the campaign's own as well).
   */
  async deleteCampaignHistory(db: AppDatabase, campaignId: string): Promise<void> {
    const ofCampaign = eq(entityChangeEvents.campaignId, campaignId);

    await db.delete(entityHistoryHorizons).where(
      sql`(${entityHistoryHorizons.entityType}, ${entityHistoryHorizons.entityId}) in (${db
        .selectDistinct({ entityType: entityChangeEvents.entityType, entityId: entityChangeEvents.entityId })
        .from(entityChangeEvents)
        .where(ofCampaign)})`,
    );
    await db.delete(entityChangeEvents).where(ofCampaign);
  }

  /**
   * Deletes the history of rows deleted for good outside a campaign purge: the entries of these
   * entities and of the rows hanging off them (`root`).
   */
  async deleteHistoryOf(db: AppDatabase, entityType: string, entityIds: readonly string[]): Promise<void> {
    if (entityIds.length === 0) return;
    const ofEntities = or(
      and(eq(entityChangeEvents.entityType, entityType), inArray(entityChangeEvents.entityId, [...entityIds])),
      and(eq(entityChangeEvents.rootType, entityType), inArray(entityChangeEvents.rootId, [...entityIds])),
    );

    await db.delete(entityHistoryHorizons).where(
      sql`(${entityHistoryHorizons.entityType}, ${entityHistoryHorizons.entityId}) in (${db
        .selectDistinct({ entityType: entityChangeEvents.entityType, entityId: entityChangeEvents.entityId })
        .from(entityChangeEvents)
        .where(ofEntities)})`,
    );
    await db.delete(entityChangeEvents).where(ofEntities);
  }

  /** The newest entry of each asset's history (its own row and the rows hanging off it), by `seq`. */
  async latestAssetSequences(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, number>> {
    if (assetIds.length === 0) return new Map();
    const asset = sql<string>`coalesce(${entityChangeEvents.rootId}, ${entityChangeEvents.entityId})`;
    const rows = await db
      .select({ assetId: asset, seq: sql<string>`max(${entityChangeEvents.seq})` })
      .from(entityChangeEvents)
      .where(this.ofAssets([...assetIds]))
      .groupBy(asset);

    return new Map(rows.map((row) => [row.assetId, Number(row.seq)]));
  }

  /**
   * The assets (own row or rows hanging off it) an account changed in the given campaigns, the
   * most recently changed first, with when it changed them last.
   */
  async listRecentAssetsOf(
    db: AppDatabase,
    actorId: string,
    campaignIds: readonly string[],
    limit: number,
  ): Promise<Array<{ assetId: string; campaignId: string; changedAt: Date }>> {
    if (campaignIds.length === 0) return [];
    const asset = sql<string>`case when ${entityChangeEvents.rootType} = 'asset' then ${entityChangeEvents.rootId} else ${entityChangeEvents.entityId} end`;
    const changedAt = sql<Date>`max(${entityChangeEvents.createdAt})`;
    const rows = await db
      .select({ assetId: asset, campaignId: sql<string>`(array_agg(${entityChangeEvents.campaignId}))[1]`, changedAt })
      .from(entityChangeEvents)
      .where(
        and(
          eq(entityChangeEvents.actorId, actorId),
          inArray(entityChangeEvents.campaignId, [...campaignIds]),
          // Recent work only: keeps the scan on the actor's newest rows.
          sql`${entityChangeEvents.createdAt} > now() - interval '90 days'`,
          or(eq(entityChangeEvents.entityType, "asset"), eq(entityChangeEvents.rootType, "asset")),
        ),
      )
      .groupBy(asset)
      .orderBy(desc(changedAt))
      .limit(limit);

    return rows.map((row) => ({ assetId: row.assetId, campaignId: row.campaignId, changedAt: new Date(row.changedAt) }));
  }

  /** The fields changed in each asset's history after the given `seq` (baselines left out). */
  async assetFieldsChangedAfter(
    db: AppDatabase,
    after: ReadonlyMap<string, number>,
  ): Promise<Map<string, { entityType: string; field: string }[]>> {
    const result = new Map<string, { entityType: string; field: string }[]>();

    if (after.size === 0) return result;
    const asset = sql<string>`coalesce(${entityChangeEvents.rootId}, ${entityChangeEvents.entityId})`;
    const rows = await db
      .selectDistinct({ assetId: asset, seq: entityChangeEvents.seq, entityType: entityChangeFields.entityType, field: entityChangeFields.field })
      .from(entityChangeFields)
      .innerJoin(entityChangeEvents, eq(entityChangeFields.eventId, entityChangeEvents.id))
      .where(and(this.ofAssets([...after.keys()]), eq(entityChangeFields.isBaseline, false)));

    for (const row of rows) {
      if (row.seq <= (after.get(row.assetId) ?? Number.MAX_SAFE_INTEGER)) continue;
      const fields = result.get(row.assetId) ?? [];

      if (!fields.some((known) => known.entityType === row.entityType && known.field === row.field)) {
        fields.push({ entityType: row.entityType, field: row.field });
      }
      result.set(row.assetId, fields);
    }

    return result;
  }

  /** Entries of these assets' own rows and of the rows hanging off them. */
  private ofAssets(assetIds: string[]) {
    return or(
      and(eq(entityChangeEvents.entityType, "asset"), inArray(entityChangeEvents.entityId, assetIds)),
      and(eq(entityChangeEvents.rootType, "asset"), inArray(entityChangeEvents.rootId, assetIds)),
    );
  }

  /** Only finds rows that still exist; the history of deleted rows is not available. */
  async findRow(db: AppDatabase, table: TrackedTable, id: string): Promise<TrackedRow | null> {
    const rows = await db
      .select()
      .from(table as never)
      .where(and(eq(table.id as never, id), isNull(table.deletedAt as never)));

    return (rows[0] as TrackedRow | undefined) ?? null;
  }

  async lockRow(db: AppDatabase, table: TrackedTable, id: string): Promise<TrackedRow | null> {
    const rows = await db
      .select()
      .from(table as never)
      .where(eq(table.id as never, id))
      .for("update");

    return (rows[0] as TrackedRow | undefined) ?? null;
  }

  async insertRow(
    db: AppDatabase,
    table: TrackedTable,
    values: Record<string, unknown>,
  ): Promise<TrackedRow> {
    const rows = (await db
      .insert(table as never)
      .values(values as never)
      .returning()) as unknown as TrackedRow[];

    return rows[0] as TrackedRow;
  }

  async updateRow(
    db: AppDatabase,
    table: TrackedTable,
    id: string,
    values: Record<string, unknown>,
  ): Promise<TrackedRow> {
    const rows = (await db
      .update(table as never)
      .set(values as never)
      .where(eq(table.id as never, id))
      .returning()) as unknown as TrackedRow[];

    return rows[0] as TrackedRow;
  }

  columnsOf(table: TrackedTable): string[] {
    return Object.keys(getTableColumns(table));
  }

  async createEvent(
    db: AppDatabase,
    event: ChangeEventInsert,
    fields: readonly ChangeFieldInsert[],
  ): Promise<ChangeEventRow> {
    const [created] = await db.insert(entityChangeEvents).values(event).returning();
    const row = created as ChangeEventRow;

    if (fields.length > 0) {
      await db.insert(entityChangeFields).values(
        fields.map((item) => ({
          ...item,
          eventId: row.id,
          entityType: row.entityType,
          entityId: row.entityId,
          entityVersion: row.entityVersion,
        })),
      );
    }

    return row;
  }

  async hasEvents(db: AppDatabase, ref: EntityRef): Promise<boolean> {
    const rows = await db
      .select({ id: entityChangeEvents.id })
      .from(entityChangeEvents)
      .where(
        and(
          eq(entityChangeEvents.entityType, ref.entityType),
          eq(entityChangeEvents.entityId, ref.entityId),
        ),
      )
      .limit(1);

    return rows.length > 0;
  }

  async findEvent(db: AppDatabase, eventId: string): Promise<ChangeEventRow | null> {
    const [row] = await db
      .select()
      .from(entityChangeEvents)
      .where(eq(entityChangeEvents.id, eventId));

    return row ?? null;
  }

  async listEventsOfAction(db: AppDatabase, actionId: string): Promise<ChangeEventRow[]> {
    return db
      .select()
      .from(entityChangeEvents)
      .where(eq(entityChangeEvents.actionId, actionId))
      .orderBy(
        entityChangeEvents.entityType,
        entityChangeEvents.entityId,
        desc(entityChangeEvents.entityVersion),
      );
  }

  /** Every changed field of the actions, with what decides whether the action can be undone. */
  async listFieldsOfActions(
    db: AppDatabase,
    actionIds: readonly string[],
  ): Promise<{ actionId: string; action: string; revertible: boolean; entityType: string; field: string; isBaseline: boolean }[]> {
    if (actionIds.length === 0) return [];

    return db
      .select({
        actionId: entityChangeEvents.actionId,
        action: entityChangeEvents.action,
        revertible: entityChangeEvents.revertible,
        entityType: entityChangeEvents.entityType,
        field: entityChangeFields.field,
        isBaseline: entityChangeFields.isBaseline,
      })
      .from(entityChangeEvents)
      .innerJoin(entityChangeFields, eq(entityChangeFields.eventId, entityChangeEvents.id))
      .where(inArray(entityChangeEvents.actionId, [...actionIds]));
  }

  async listFieldsOfEvent(db: AppDatabase, eventId: string): Promise<ChangeFieldRow[]> {
    return db.select().from(entityChangeFields).where(eq(entityChangeFields.eventId, eventId));
  }

  /** Fields of an event that were already undone. */
  async listRevertedFields(db: AppDatabase, eventId: string): Promise<string[]> {
    const rows = await db
      .select({ field: entityChangeFields.field })
      .from(entityChangeFields)
      .innerJoin(entityChangeEvents, eq(entityChangeFields.eventId, entityChangeEvents.id))
      .where(eq(entityChangeEvents.revertsEventId, eventId));

    return rows.map((row) => row.field);
  }

  async findHorizon(db: AppDatabase, ref: EntityRef, field: string): Promise<number | null> {
    const [row] = await db
      .select({ version: entityHistoryHorizons.trimmedThroughVersion })
      .from(entityHistoryHorizons)
      .where(
        and(
          eq(entityHistoryHorizons.entityType, ref.entityType),
          eq(entityHistoryHorizons.entityId, ref.entityId),
          eq(entityHistoryHorizons.field, field),
        ),
      );

    return row?.version ?? null;
  }

  /** Newest change of a field after a version, joined with who made it. */
  async findLatestChangeAfter(db: AppDatabase, ref: EntityRef, field: string, version: number) {
    const [row] = await db
      .select({
        version: entityChangeFields.entityVersion,
        actorId: entityChangeEvents.actorId,
        changedAt: entityChangeFields.lastChangedAt,
      })
      .from(entityChangeFields)
      .innerJoin(entityChangeEvents, eq(entityChangeFields.eventId, entityChangeEvents.id))
      .where(
        and(
          eq(entityChangeFields.entityType, ref.entityType),
          eq(entityChangeFields.entityId, ref.entityId),
          eq(entityChangeFields.field, field),
          gt(entityChangeFields.entityVersion, version),
        ),
      )
      .orderBy(desc(entityChangeFields.entityVersion))
      .limit(1);

    return row ?? null;
  }

  /**
   * Value of a field at a version: the newest entry up to it. Unknown when trimmed entries could
   * lie between that entry and the version.
   */
  async findValueAt(
    db: AppDatabase,
    ref: EntityRef,
    field: string,
    version: number,
  ): Promise<FieldValueAt> {
    const values = await this.findValuesAt(db, ref, [field], version);

    return values.get(field) ?? { known: false };
  }

  /**
   * `findValueAt` for several fields of one entity in two queries: the newest entry of each field
   * up to the version (`DISTINCT ON`), then the trim marks of the fields that have one.
   */
  async findValuesAt(
    db: AppDatabase,
    ref: EntityRef,
    fields: readonly string[],
    version: number,
  ): Promise<Map<string, FieldValueAt>> {
    const result = new Map<string, FieldValueAt>(
      fields.map((field) => [field, { known: false } as const]),
    );

    if (fields.length === 0) {
      return result;
    }

    const rows = await db
      .selectDistinctOn([entityChangeFields.field], {
        field: entityChangeFields.field,
        version: entityChangeFields.entityVersion,
        value: entityChangeFields.newValue,
      })
      .from(entityChangeFields)
      .where(
        and(
          eq(entityChangeFields.entityType, ref.entityType),
          eq(entityChangeFields.entityId, ref.entityId),
          inArray(entityChangeFields.field, [...fields]),
          lte(entityChangeFields.entityVersion, version),
        ),
      )
      .orderBy(entityChangeFields.field, desc(entityChangeFields.entityVersion));

    // An entry of the version itself is the value; every other field may have lost entries up to it.
    const exact = new Set(rows.filter((row) => row.version === version).map((row) => row.field));
    const older = fields.filter((field) => !exact.has(field));
    const horizons = new Map<string, number>();

    if (older.length > 0) {
      const marks = await db
        .select({
          field: entityHistoryHorizons.field,
          version: entityHistoryHorizons.trimmedThroughVersion,
        })
        .from(entityHistoryHorizons)
        .where(
          and(
            eq(entityHistoryHorizons.entityType, ref.entityType),
            eq(entityHistoryHorizons.entityId, ref.entityId),
            inArray(entityHistoryHorizons.field, older),
          ),
        );

      for (const mark of marks) {
        horizons.set(mark.field, mark.version);
      }
    }

    for (const row of rows) {
      const horizon = horizons.get(row.field);

      if (row.version === version || horizon === undefined || row.version > horizon) {
        result.set(row.field, { known: true, value: row.value });
      }
    }

    for (const field of horizons.keys()) {
      if (!result.get(field)?.known) result.set(field, { known: false, trimmed: true });
    }

    return result;
  }

  async listFieldChanges(
    db: AppDatabase,
    params: EntityRef & {
      field?: string;
      limit: number;
      before?: number;
      /** Only the rows of the event with this `seq` (the rest of an event cut at a page end). */
      atSeq?: number;
      includeChildren?: boolean;
    },
  ) {
    const self = and(
      eq(entityChangeEvents.entityType, params.entityType),
      eq(entityChangeEvents.entityId, params.entityId),
    );
    const scope = params.includeChildren
      ? or(
          self,
          and(
            eq(entityChangeEvents.rootType, params.entityType),
            eq(entityChangeEvents.rootId, params.entityId),
          ),
        )
      : self;

    return db
      .select({ event: entityChangeEvents, change: entityChangeFields })
      .from(entityChangeFields)
      .innerJoin(entityChangeEvents, eq(entityChangeFields.eventId, entityChangeEvents.id))
      .where(
        and(
          scope,
          params.field ? eq(entityChangeFields.field, params.field) : undefined,
          params.before !== undefined ? lt(entityChangeEvents.seq, params.before) : undefined,
          params.atSeq !== undefined ? eq(entityChangeEvents.seq, params.atSeq) : undefined,
        ),
      )
      .orderBy(desc(entityChangeEvents.seq), entityChangeFields.field)
      .limit(params.limit);
  }

  /**
   * Removes the oldest entries of a field once it holds `limit + TRIM_BUFFER` entries. The first
   * version is never removed.
   *
   * @returns True when entries were removed.
   */
  async deleteOldFieldChanges(
    db: AppDatabase,
    ref: EntityRef,
    field: string,
    limit: number,
  ): Promise<boolean> {
    const fieldScope = and(
      eq(entityChangeFields.entityType, ref.entityType),
      eq(entityChangeFields.entityId, ref.entityId),
      eq(entityChangeFields.field, field),
      eq(entityChangeFields.isBaseline, false),
    );

    const [overflow] = await db
      .select({ version: entityChangeFields.entityVersion })
      .from(entityChangeFields)
      .where(fieldScope)
      .orderBy(desc(entityChangeFields.entityVersion))
      .limit(1)
      .offset(limit + TRIM_BUFFER - 1);

    if (!overflow) {
      return false;
    }

    const [cutoff] = await db
      .select({ version: entityChangeFields.entityVersion })
      .from(entityChangeFields)
      .where(fieldScope)
      .orderBy(desc(entityChangeFields.entityVersion))
      .limit(1)
      .offset(limit);

    const cutoffVersion = (cutoff ?? overflow).version;

    const removed = await db
      .delete(entityChangeFields)
      .where(and(fieldScope, lte(entityChangeFields.entityVersion, cutoffVersion)))
      .returning({ eventId: entityChangeFields.eventId });

    await db
      .insert(entityHistoryHorizons)
      .values({ ...ref, field, trimmedThroughVersion: cutoffVersion })
      .onConflictDoUpdate({
        target: [
          entityHistoryHorizons.entityType,
          entityHistoryHorizons.entityId,
          entityHistoryHorizons.field,
        ],
        set: {
          trimmedThroughVersion: sql`greatest(${entityHistoryHorizons.trimmedThroughVersion}, ${cutoffVersion})`,
        },
      });

    await db.delete(entityChangeEvents).where(
      and(
        inArray(
          entityChangeEvents.id,
          removed.map((item) => item.eventId),
        ),
        notExists(
          db
            .select({ eventId: entityChangeFields.eventId })
            .from(entityChangeFields)
            .where(eq(entityChangeFields.eventId, entityChangeEvents.id)),
        ),
      ),
    );

    return true;
  }

  /**
   * Claims an idempotency key. A parallel request with the same key waits here until the first
   * one commits or rolls back.
   *
   * @returns The earlier action id when the key was already used, otherwise null.
   */
  async claimIdempotencyKey(
    db: AppDatabase,
    params: { actorId: string; key: string; actionId: string },
  ): Promise<string | null> {
    await db
      .delete(historyIdempotencyKeys)
      .where(
        and(
          eq(historyIdempotencyKeys.actorId, params.actorId),
          lt(historyIdempotencyKeys.expiresAt, new Date()),
        ),
      );

    const [claimed] = await db
      .insert(historyIdempotencyKeys)
      .values({ ...params, expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS) })
      .onConflictDoNothing()
      .returning({ actionId: historyIdempotencyKeys.actionId });

    if (claimed) {
      return null;
    }

    const [existing] = await db
      .select({ actionId: historyIdempotencyKeys.actionId })
      .from(historyIdempotencyKeys)
      .where(
        and(
          eq(historyIdempotencyKeys.actorId, params.actorId),
          eq(historyIdempotencyKeys.key, params.key),
        ),
      );

    return existing?.actionId ?? null;
  }
}
