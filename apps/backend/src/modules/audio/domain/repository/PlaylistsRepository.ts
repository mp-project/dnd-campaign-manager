import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { playlists } from "#src/modules/audio/domain/entities/AudioTables";

export type PlaylistRow = typeof playlists.$inferSelect;

/** A playlist with its asset, which holds name, summary and status. */
export type PlaylistWithAsset = { playlist: PlaylistRow; asset: AssetRow };

/** Playlist rows only change through the history; reads join the asset they belong to. */
export class PlaylistsRepository {
  async findById(db: AppDatabase, playlistId: string): Promise<PlaylistWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(playlists.id, playlistId), isNull(playlists.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, PlaylistWithAsset>> {
    if (assetIds.length === 0) return new Map();

    const rows = await this.selectWithAsset(db).where(and(inArray(playlists.assetId, [...assetIds]), isNull(playlists.deletedAt)));

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The playlists of a campaign `where` (a condition on their asset) lets through, by name. */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined },
  ): Promise<PlaylistWithAsset[]> {
    if (filter.assetIds?.length === 0) return [];

    return this.selectWithAsset(db)
      .where(
        and(
          eq(playlists.campaignId, filter.campaignId),
          isNull(playlists.deletedAt),
          filter.where,
          filter.assetIds ? inArray(playlists.assetId, [...filter.assetIds]) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(playlists.id));
  }

  /** Playlist ids by asset id; assets without an active playlist are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) return new Map();

    const rows = await db
      .select({ id: playlists.id, assetId: playlists.assetId })
      .from(playlists)
      .where(and(inArray(playlists.assetId, [...assetIds]), isNull(playlists.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ playlist: playlists, asset: assets })
        .from(playlists)
        .innerJoin(assets, and(eq(assets.id, playlists.assetId), isNull(assets.deletedAt))),
    );
  }
}
