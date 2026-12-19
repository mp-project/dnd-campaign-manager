import { and, asc, eq, inArray, isNull, or, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { encounters } from "#src/modules/encounters/domain/entities/EncountersTable";

export type EncounterRow = typeof encounters.$inferSelect;

/** An encounter with its asset, which holds name, summary and status. */
export type EncounterWithAsset = { encounter: EncounterRow; asset: AssetRow };

/** Encounter rows only change through the history; reads join the asset they belong to. */
export class EncountersRepository {
  /** Encounters of the campaign naming a playlist or sound (the music's "Kommt vor in"). */
  async listNamingMusic(db: AppDatabase, input: { campaignId: string; assetId: string }): Promise<{ assetId: string; type: string }[]> {
    const rows = await db
      .select({
        assetId: encounters.assetId,
        playlist: sql<boolean>`${encounters.playlistAssetId} = ${input.assetId}`,
      })
      .from(encounters)
      .where(
        and(
          eq(encounters.campaignId, input.campaignId),
          isNull(encounters.deletedAt),
          or(eq(encounters.playlistAssetId, input.assetId), sql`${input.assetId} = any(${encounters.soundAssetIds})`),
        ),
      );

    return rows.map((row) => ({ assetId: row.assetId, type: row.playlist ? "ENCOUNTER_PLAYLIST" : "ENCOUNTER_SOUND" }));
  }

  async findById(db: AppDatabase, encounterId: string): Promise<EncounterWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(encounters.id, encounterId), isNull(encounters.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, EncounterWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(encounters.assetId, [...assetIds]), isNull(encounters.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /**
   * The encounters of a campaign `where` (a condition on their asset) lets through, by name.
   * `involvedAssetId`: at that place, or with that person or monster taking part.
   */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined; involvedAssetId?: string | undefined },
  ): Promise<EncounterWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    const involved = filter.involvedAssetId;

    return this.selectWithAsset(db)
      .where(
        and(
          eq(encounters.campaignId, filter.campaignId),
          isNull(encounters.deletedAt),
          filter.where,
          filter.assetIds ? inArray(encounters.assetId, [...filter.assetIds]) : undefined,
          involved
            ? or(
                eq(encounters.locationAssetId, involved),
                sql`${encounters.npcs} @> ${JSON.stringify([{ npcAssetId: involved }])}::jsonb`,
                sql`${encounters.monsters} @> ${JSON.stringify([{ monsterAssetId: involved }])}::jsonb`,
              )
            : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(encounters.id));
  }

  /** Encounter ids by asset id; assets without an active encounter are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: encounters.id, assetId: encounters.assetId })
      .from(encounters)
      .where(and(inArray(encounters.assetId, [...assetIds]), isNull(encounters.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ encounter: encounters, asset: assets })
        .from(encounters)
        .innerJoin(assets, and(eq(assets.id, encounters.assetId), isNull(assets.deletedAt))),
    );
  }
}
