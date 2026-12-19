import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { factions } from "#src/modules/factions/domain/entities/FactionsTable";

export type FactionRow = typeof factions.$inferSelect;

/** A faction with its asset, which holds name, summary and status. */
export type FactionWithAsset = { faction: FactionRow; asset: AssetRow };

/** Faction rows only change through the history; reads join the asset they belong to. */
export class FactionsRepository {
  async findById(db: AppDatabase, factionId: string): Promise<FactionWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(factions.id, factionId), isNull(factions.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, FactionWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(factions.assetId, [...assetIds]), isNull(factions.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The factions of a campaign `where` (a condition on their asset) lets through, by name. */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined },
  ): Promise<FactionWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    return this.selectWithAsset(db)
      .where(
        and(
          eq(factions.campaignId, filter.campaignId),
          isNull(factions.deletedAt),
          filter.where,
          filter.assetIds ? inArray(factions.assetId, [...filter.assetIds]) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(factions.id));
  }

  /** Faction ids by asset id; assets without an active faction are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: factions.id, assetId: factions.assetId })
      .from(factions)
      .where(and(inArray(factions.assetId, [...assetIds]), isNull(factions.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ faction: factions, asset: assets })
        .from(factions)
        .innerJoin(assets, and(eq(assets.id, factions.assetId), isNull(assets.deletedAt))),
    );
  }
}
