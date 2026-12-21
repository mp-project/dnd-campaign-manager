import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import { contentTextsBelow, withContentTexts } from "#core/content/contentTexts";
import type { ContentLanguage } from "#core/content/language";
import { shownLanguage } from "#core/content/shownLanguage";
import { escapeLike } from "#core/db/escapeLike";
import type { AppDatabase } from "#core/db/pool";
import { assets, assetTranslations } from "#src/modules/assets/domain/entities/AssetsTable";

type AssetRow = typeof assets.$inferSelect;
type TranslationRow = Pick<typeof assetTranslations.$inferSelect, "assetId" | "title" | "summary" | "texts">;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isAsset = (value: unknown): value is AssetRow => isRecord(value) && "assetType" in value && "title" in value && "rulesetPolicy" in value;

async function translationsOf(db: AppDatabase, language: ContentLanguage, assetIds: readonly string[]): Promise<Map<string, TranslationRow>> {
  const rows =
    assetIds.length === 0
      ? []
      : await db
          .select({
            assetId: assetTranslations.assetId,
            title: assetTranslations.title,
            summary: assetTranslations.summary,
            texts: assetTranslations.texts,
          })
          .from(assetTranslations)
          .where(
            and(inArray(assetTranslations.assetId, [...assetIds]), eq(assetTranslations.language, language), isNull(assetTranslations.deletedAt)),
          );

  return new Map(rows.map((row) => [row.assetId, row]));
}

async function translate(db: AppDatabase, language: ContentLanguage, rows: readonly unknown[]): Promise<unknown[]> {
  const assetOf = (row: unknown): AssetRow | undefined =>
    isAsset(row) ? row : isRecord(row) ? (Object.values(row).find(isAsset) as AssetRow | undefined) : undefined;
  const foreign = rows.flatMap((row) => {
    const asset = assetOf(row);

    return asset && asset.language !== language ? [asset.id] : [];
  });
  const translations = await translationsOf(db, language, [...new Set(foreign)]);

  if (translations.size === 0) return [...rows];
  return rows.map((row) => {
    const asset = assetOf(row);
    const translation = asset && translations.get(asset.id);

    if (!asset || !translation) return row;
    const shown = { ...asset, title: translation.title ?? asset.title, summary: translation.summary ?? asset.summary };

    if (row === asset) return shown;
    return Object.fromEntries(
      Object.entries(row as Record<string, unknown>).map(([name, value]) => [
        name,
        value === asset ? shown : isRecord(value) && value.assetId === asset.id ? withContentTexts(value, translation.texts) : value,
      ]),
    );
  });
}

/**
 * Reads content in the language the request shows it in: every query that selects assets (alone, or
 * `asset` next to the content's row) goes through this. Outside a reading request, and for content
 * without a translation, the rows stay as they are stored.
 */
export function translatedContent<Query extends { execute: (...args: never[]) => Promise<unknown[]> }>(db: AppDatabase, query: Query): Query {
  const language = shownLanguage();

  if (!language) return query;
  const execute = query.execute.bind(query) as () => Promise<unknown[]>;

  return Object.assign(query, { execute: async () => translate(db, language, await execute()) });
}

/** The same for rows stored apart from their content, whose texts lie below `prefix`. */
export async function translatedParts<Row extends { assetId: string }>(db: AppDatabase, prefix: string, rows: readonly Row[]): Promise<Row[]> {
  const language = shownLanguage();

  if (!language) return [...rows];
  const translations = await translationsOf(db, language, [...new Set(rows.map((row) => row.assetId))]);

  return rows.map((row) => {
    const translation = translations.get(row.assetId);

    return translation ? withContentTexts(row, contentTextsBelow(translation.texts, prefix)) : row;
  });
}

/** The name content is shown by, as an expression on `assets`, for sorting and for queries of names only. */
export function shownTitle(): SQL<string> {
  const language = shownLanguage();

  return language
    ? sql<string>`coalesce((select ${assetTranslations.title} from ${assetTranslations} where ${assetTranslations.assetId} = ${assets.id}
        and ${assetTranslations.language} = ${language} and ${assetTranslations.deletedAt} is null), ${assets.title})`
    : sql<string>`${assets.title}`;
}

/** Content whose name contains the text, in its original language or any translation. */
export function titleContains(search: string): SQL {
  const pattern = `%${escapeLike(search)}%`;

  return sql`(${assets.title} ilike ${pattern} or exists (select 1 from ${assetTranslations}
    where ${assetTranslations.assetId} = ${assets.id} and ${assetTranslations.deletedAt} is null and ${assetTranslations.title} ilike ${pattern}))`;
}
