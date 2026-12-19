import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { monsters } from "#src/modules/monsters/domain/entities/MonstersTable";

export type MonsterRow = typeof monsters.$inferSelect;

/** A monster with its asset, which holds name, summary and status. */
export type MonsterWithAsset = { monster: MonsterRow; asset: AssetRow };

/** Monster rows only change through the history; reads join the asset they belong to. */
export class MonstersRepository {
  async findById(db: AppDatabase, monsterId: string): Promise<MonsterWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(monsters.id, monsterId), isNull(monsters.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, MonsterWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(monsters.assetId, [...assetIds]), isNull(monsters.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The monsters of a campaign `where` (a condition on their asset) lets through, by name. */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined },
  ): Promise<MonsterWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    return this.selectWithAsset(db)
      .where(
        and(
          eq(monsters.campaignId, filter.campaignId),
          isNull(monsters.deletedAt),
          filter.where,
          filter.assetIds ? inArray(monsters.assetId, [...filter.assetIds]) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(monsters.id));
  }

  /** Monster ids by asset id; assets without an active monster are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: monsters.id, assetId: monsters.assetId })
      .from(monsters)
      .where(and(inArray(monsters.assetId, [...assetIds]), isNull(monsters.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ monster: monsters, asset: assets })
        .from(monsters)
        .innerJoin(assets, and(eq(assets.id, monsters.assetId), isNull(assets.deletedAt))),
    );
  }
}
