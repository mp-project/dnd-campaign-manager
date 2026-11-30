import { and, asc, eq, gt, ilike, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm";
import { escapeLike } from "#core/db/escapeLike";

import type { AppDatabase } from "#core/db/pool";
import { decodeNumberCursor } from "#core/http/listResponse";
import { assets, type AssetRow } from "#src/modules/assets/index";
import { notes } from "#src/modules/notes/domain/entities/NotesTable";
import type { NoteCategory, NoteVisibility } from "#src/modules/notes/domain/dto/BaseNoteDto";

export type NoteRow = typeof notes.$inferSelect;

/** A note with its asset, which holds name, summary and status, and the ids of its tags. */
export type NoteRecord = { note: NoteRow; asset: AssetRow; tagIds: readonly string[] };

export type NoteWithAsset = Omit<NoteRecord, "tagIds">;

export type NotePage = {
  items: NoteWithAsset[];
  hasMore: boolean;
};

export type NoteListFilter = {
  /** Which notes, as a condition on their asset (e.g. `ContentAccess.listWhere`). */
  where: SQL;
  limit: number;
  cursor?: string | undefined;
  category?: NoteCategory | undefined;
  visibility?: NoteVisibility | undefined;
  pinned?: boolean | undefined;
  /** Only notes written by this account. */
  authorId?: string | undefined;
  search?: string | undefined;
  /** Only notes of these assets, e.g. those carrying a tag. */
  assetIds?: readonly string[] | undefined;
};

/** Pinned notes first, then by `sortOrder` (at most 1 000 000), as one number for the cursor. */
export const UNPINNED_OFFSET = 2_000_000;
const LIST_POSITION = sql<number>`(case when ${notes.pinned} then ${notes.sortOrder} else ${notes.sortOrder} + ${sql.raw(String(UNPINNED_OFFSET))} end)`;

/** Where a note stands in the lists; the cursor's sort value. */
export function listPositionOf(note: Pick<NoteRow, "pinned" | "sortOrder">): number {
  return note.pinned ? note.sortOrder : note.sortOrder + UNPINNED_OFFSET;
}

/** Note rows only change through the history; reads join the asset they belong to. */
export class NotesRepository {
  async findById(db: AppDatabase, noteId: string): Promise<NoteWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(notes.id, noteId), isNull(notes.deletedAt)),
    );

    return row ?? null;
  }

  async findByAssetId(db: AppDatabase, assetId: string): Promise<NoteWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(notes.assetId, assetId), isNull(notes.deletedAt)),
    );

    return row ?? null;
  }

  /** Note ids by asset id; assets without an active note are missing from the result. */
  async findIdsByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: notes.id, assetId: notes.assetId })
      .from(notes)
      .where(and(inArray(notes.assetId, [...assetIds]), isNull(notes.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  async listPage(db: AppDatabase, filter: NoteListFilter): Promise<NotePage> {
    if (filter.assetIds?.length === 0) {
      return { items: [], hasMore: false };
    }

    const rows = await this.selectWithAsset(db)
      .where(
        and(
          isNull(notes.deletedAt),
          filter.where,
          filter.category ? eq(notes.category, filter.category) : undefined,
          filter.visibility ? eq(notes.visibility, filter.visibility) : undefined,
          filter.pinned !== undefined ? eq(notes.pinned, filter.pinned) : undefined,
          filter.authorId ? eq(assets.createdBy, filter.authorId) : undefined,
          filter.assetIds ? inArray(notes.assetId, [...filter.assetIds]) : undefined,
          filter.search ? ilike(assets.title, `%${escapeLike(filter.search)}%`) : undefined,
          this.buildCursorWhere(filter.cursor),
        ),
      )
      .orderBy(asc(LIST_POSITION), asc(notes.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  private selectWithAsset(db: AppDatabase) {
    return db
      .select({ note: notes, asset: assets })
      .from(notes)
      .innerJoin(assets, and(eq(assets.id, notes.assetId), isNull(assets.deletedAt)));
  }

  private buildCursorWhere(cursor: string | undefined): SQL | undefined {
    if (!cursor) {
      return undefined;
    }

    const { value, id } = decodeNumberCursor(cursor);

    return or(gt(LIST_POSITION, value), and(eq(LIST_POSITION, value), gt(notes.id, id)));
  }

  /**
   * Note assets of the campaign a player reads besides their own: shared with everybody or with
   * them. Status is the access session's (players read active ones).
   */
  async listReadableAssetIds(db: AppDatabase, campaignId: string, viewerId: string): Promise<string[]> {
    const rows = await db
      .select({ assetId: notes.assetId })
      .from(notes)
      .innerJoin(assets, eq(assets.id, notes.assetId))
      .where(
        and(
          eq(notes.campaignId, campaignId),
          isNull(notes.deletedAt),
          or(
            eq(assets.createdBy, viewerId),
            eq(notes.visibility, "ALL"),
            and(eq(notes.visibility, "SELECTED"), sql`${notes.visibleTo} ? ${viewerId}`),
          ),
        ),
      );

    return rows.map((row) => row.assetId);
  }

  /** The category of each note asset, for the search groups. */
  async listCategories(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) return new Map();

    const rows = await db
      .select({ assetId: notes.assetId, category: notes.category })
      .from(notes)
      .where(and(inArray(notes.assetId, [...assetIds]), isNull(notes.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.category]));
  }

  /** Note assets of the campaign private to somebody else than the viewer. */
  async listPrivateAssetIdsOfOthers(db: AppDatabase, campaignId: string, viewerId: string): Promise<string[]> {
    const rows = await db
      .select({ assetId: notes.assetId })
      .from(notes)
      .innerJoin(assets, eq(assets.id, notes.assetId))
      .where(
        and(
          eq(notes.campaignId, campaignId),
          isNull(notes.deletedAt),
          eq(notes.visibility, "PRIVATE"),
          ne(assets.createdBy, viewerId),
        ),
      );

    return rows.map((row) => row.assetId);
  }
}
