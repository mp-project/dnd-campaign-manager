import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { npcs } from "#src/modules/npcs/domain/entities/NpcsTable";

export type NpcRow = typeof npcs.$inferSelect;

/** A person with its asset, which holds name, summary and status. */
export type NpcWithAsset = { npc: NpcRow; asset: AssetRow };

/** Person rows only change through the history; reads join the asset they belong to. */
export class NpcsRepository {
  async findById(db: AppDatabase, npcId: string): Promise<NpcWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(npcs.id, npcId), isNull(npcs.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, NpcWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(npcs.assetId, [...assetIds]), isNull(npcs.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The persons of a campaign `where` (a condition on their asset) lets through, by name. */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetId?: string | undefined; locationAssetId?: string | undefined },
  ): Promise<NpcWithAsset[]> {
    return this.selectWithAsset(db)
      .where(
        and(
          eq(npcs.campaignId, filter.campaignId),
          isNull(npcs.deletedAt),
          filter.where,
          filter.assetId ? eq(npcs.assetId, filter.assetId) : undefined,
          filter.locationAssetId ? eq(npcs.locationAssetId, filter.locationAssetId) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(npcs.id));
  }

  /** Person ids by asset id; assets without an active person are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: npcs.id, assetId: npcs.assetId })
      .from(npcs)
      .where(and(inArray(npcs.assetId, [...assetIds]), isNull(npcs.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ npc: npcs, asset: assets })
        .from(npcs)
        .innerJoin(assets, and(eq(assets.id, npcs.assetId), isNull(assets.deletedAt))),
    );
  }
}
