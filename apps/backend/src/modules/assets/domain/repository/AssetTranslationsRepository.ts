import { and, asc, eq, gt, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import type { AssetType } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { ContentTable, ContentTypeDefinition } from "#src/modules/assets/service/ContentTypeRegistry";
import { assets, assetTranslations } from "#src/modules/assets/domain/entities/AssetsTable";

export type AssetTranslationRow = typeof assetTranslations.$inferSelect;

/** Translation rows only change through the history. */
export class AssetTranslationsRepository {
  async find(db: AppDatabase, assetId: string, language: ContentLanguage): Promise<AssetTranslationRow | null> {
    const [row] = await db
      .select()
      .from(assetTranslations)
      .where(and(eq(assetTranslations.assetId, assetId), eq(assetTranslations.language, language), isNull(assetTranslations.deletedAt)));

    return row ?? null;
  }

  async listOfAsset(db: AppDatabase, assetId: string): Promise<AssetTranslationRow[]> {
    return db
      .select()
      .from(assetTranslations)
      .where(and(eq(assetTranslations.assetId, assetId), isNull(assetTranslations.deletedAt)))
      .orderBy(asc(assetTranslations.language));
  }

  async listOfAssets(db: AppDatabase, assetIds: readonly string[]): Promise<AssetTranslationRow[]> {
    if (assetIds.length === 0) return [];

    return db
      .select()
      .from(assetTranslations)
      .where(and(inArray(assetTranslations.assetId, [...assetIds]), isNull(assetTranslations.deletedAt)))
      .orderBy(asc(assetTranslations.language));
  }

  /** The campaign's content of these types that can be translated into the language, one page in id order after `after`. */
  async listTranslatableIds(
    db: AppDatabase,
    filter: { campaignId: string; language: ContentLanguage; assetTypes: readonly AssetType[]; after: string | null; limit: number },
  ): Promise<string[]> {
    if (filter.assetTypes.length === 0) return [];
    const rows = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          eq(assets.campaignId, filter.campaignId),
          inArray(assets.assetType, [...filter.assetTypes]),
          ne(assets.status, "ARCHIVED"),
          isNotNull(assets.language),
          ne(assets.language, filter.language),
          isNull(assets.deletedAt),
          filter.after === null ? undefined : gt(assets.id, filter.after),
        ),
      )
      .orderBy(asc(assets.id))
      .limit(filter.limit);

    return rows.map((row) => row.id);
  }

  /** The id the content has in its own module's table. */
  async findContentId(db: AppDatabase, assetId: string, table: ContentTable): Promise<string | null> {
    const [row] = await db
      .select({ id: table.id })
      .from(table as PgTable)
      .where(and(eq(table.assetId, assetId), isNull(table.deletedAt)));

    return row ? String(row.id) : null;
  }

  /** The stored row of content with its parts, in the words of its author. */
  async findContentRow(
    db: AppDatabase,
    assetId: string,
    { table, parts = {} }: Pick<NonNullable<ContentTypeDefinition["texts"]>, "table" | "parts">,
  ): Promise<Record<string, unknown> | null> {
    const load = async (from: ContentTable): Promise<Record<string, unknown> | null> => {
      const [row] = await db
        .select()
        .from(from as PgTable)
        .where(and(eq(from.assetId, assetId), isNull(from.deletedAt)));

      return row ?? null;
    };
    const row = await load(table);

    for (const [name, part] of Object.entries(parts)) {
      if (row) row[name] = await load(part);
    }
    return row;
  }
}
