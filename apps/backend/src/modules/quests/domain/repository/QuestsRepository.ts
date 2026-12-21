import { and, asc, eq, inArray, isNull, or, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { quests } from "#src/modules/quests/domain/entities/QuestsTable";

export type QuestRow = typeof quests.$inferSelect;

/** A quest with its asset, which holds name, summary and status. */
export type QuestWithAsset = { quest: QuestRow; asset: AssetRow };

/** Quest rows only change through the history; reads join the asset they belong to. */
export class QuestsRepository {
  async findById(db: AppDatabase, questId: string): Promise<QuestWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(quests.id, questId), isNull(quests.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, QuestWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(quests.assetId, [...assetIds]), isNull(quests.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The quests of a campaign `where` (a condition on their asset) lets through, by name. */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined; involvedAssetId?: string | undefined },
  ): Promise<QuestWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    return this.selectWithAsset(db)
      .where(
        and(
          eq(quests.campaignId, filter.campaignId),
          isNull(quests.deletedAt),
          filter.where,
          filter.assetIds ? inArray(quests.assetId, [...filter.assetIds]) : undefined,
          filter.involvedAssetId
            ? or(
                eq(quests.giverAssetId, filter.involvedAssetId),
                eq(quests.handInAssetId, filter.involvedAssetId),
                eq(quests.locationAssetId, filter.involvedAssetId),
              )
            : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(quests.id));
  }

  /** Quest ids by asset id; assets without an active quest are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: quests.id, assetId: quests.assetId })
      .from(quests)
      .where(and(inArray(quests.assetId, [...assetIds]), isNull(quests.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ quest: quests, asset: assets })
        .from(quests)
        .innerJoin(assets, and(eq(assets.id, quests.assetId), isNull(assets.deletedAt))),
    );
  }
}
