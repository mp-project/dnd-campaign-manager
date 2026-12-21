import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { sounds } from "#src/modules/audio/domain/entities/AudioTables";

export type SoundRow = typeof sounds.$inferSelect;

/** A sound with its asset, which holds name, summary and status. */
export type SoundWithAsset = { sound: SoundRow; asset: AssetRow };

/** Sound rows only change through the history; reads join the asset they belong to. */
export class SoundsRepository {
  async findById(db: AppDatabase, soundId: string): Promise<SoundWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(sounds.id, soundId), isNull(sounds.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, SoundWithAsset>> {
    if (assetIds.length === 0) return new Map();

    const rows = await this.selectWithAsset(db).where(
      and(inArray(sounds.assetId, [...assetIds]), isNull(sounds.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The sounds of a campaign `where` lets through, by name; `kinds` narrows them. */
  async list(
    db: AppDatabase,
    filter: {
      campaignId: string;
      where: SQL;
      assetIds?: readonly string[] | undefined;
      kinds?: readonly SoundRow["kind"][] | undefined;
    },
  ): Promise<SoundWithAsset[]> {
    if (filter.assetIds?.length === 0) return [];

    return this.selectWithAsset(db)
      .where(
        and(
          eq(sounds.campaignId, filter.campaignId),
          isNull(sounds.deletedAt),
          filter.where,
          filter.assetIds ? inArray(sounds.assetId, [...filter.assetIds]) : undefined,
          filter.kinds?.length ? inArray(sounds.kind, [...filter.kinds]) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(sounds.id));
  }

  /** Sound ids by asset id; assets without an active sound are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) return new Map();

    const rows = await db
      .select({ id: sounds.id, assetId: sounds.assetId })
      .from(sounds)
      .where(and(inArray(sounds.assetId, [...assetIds]), isNull(sounds.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ sound: sounds, asset: assets })
        .from(sounds)
        .innerJoin(assets, and(eq(assets.id, sounds.assetId), isNull(assets.deletedAt))),
    );
  }
}
