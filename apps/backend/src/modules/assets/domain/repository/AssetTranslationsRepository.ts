import { and, asc, eq, isNull } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import type { ContentTable, ContentTypeDefinition } from "#src/modules/assets/service/ContentTypeRegistry";
import { assetTranslations } from "#src/modules/assets/domain/entities/AssetsTable";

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
