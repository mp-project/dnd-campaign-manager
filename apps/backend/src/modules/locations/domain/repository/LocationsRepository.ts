import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { locations } from "#src/modules/locations/domain/entities/LocationsTable";

export type LocationRow = typeof locations.$inferSelect;

/** A location with its asset, which holds name, summary and status. */
export type LocationWithAsset = { location: LocationRow; asset: AssetRow };

/** What the hierarchy needs of every place of a campaign: where it lies, its kind and its name. */
export type LocationNode = {
  id: string;
  assetId: string;
  parentId: string | null;
  type: LocationRow["locationType"];
  name: string;
  status: AssetRow["status"];
};

/** Location rows only change through the history; reads join the asset they belong to. */
export class LocationsRepository {
  /** Places of the campaign suggesting a sound as ambience (the music's "Kommt vor in"). */
  async listNamingMusic(db: AppDatabase, input: { campaignId: string; assetId: string }): Promise<{ assetId: string; type: string }[]> {
    const rows = await db
      .select({ assetId: locations.assetId })
      .from(locations)
      .where(
        and(
          eq(locations.campaignId, input.campaignId),
          isNull(locations.deletedAt),
          sql`${input.assetId} = any(${locations.ambienceAssetIds})`,
        ),
      );

    return rows.map((row) => ({ assetId: row.assetId, type: "LOCATION_AMBIENCE" }));
  }

  async findById(db: AppDatabase, locationId: string): Promise<LocationWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(locations.id, locationId), isNull(locations.deletedAt)),
    );

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, LocationWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(locations.assetId, [...assetIds]), isNull(locations.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The places of a campaign `where` (a condition on their asset) lets through, by name. */
  async list(db: AppDatabase, filter: { campaignId: string; where: SQL; assetId?: string | undefined }): Promise<LocationWithAsset[]> {
    return this.selectWithAsset(db)
      .where(
        and(
          eq(locations.campaignId, filter.campaignId),
          isNull(locations.deletedAt),
          filter.where,
          filter.assetId ? eq(locations.assetId, filter.assetId) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(locations.id));
  }

  /** Every place of the campaign, archived ones too, for paths and parents. */
  async listNodes(db: AppDatabase, campaignId: string): Promise<LocationNode[]> {
    return db
      .select({
        id: locations.id,
        assetId: locations.assetId,
        parentId: locations.parentId,
        type: locations.locationType,
        name: shownTitle(),
        status: assets.status,
      })
      .from(locations)
      .innerJoin(assets, and(eq(assets.id, locations.assetId), isNull(assets.deletedAt)))
      .where(and(eq(locations.campaignId, campaignId), isNull(locations.deletedAt)));
  }

  /** Places of the campaign with a way to this one. */
  async listConnectedTo(db: AppDatabase, campaignId: string, locationId: string): Promise<LocationWithAsset[]> {
    return this.selectWithAsset(db).where(
      and(
        eq(locations.campaignId, campaignId),
        isNull(locations.deletedAt),
        sql`${locations.connections} @> ${JSON.stringify([{ targetId: locationId }])}::jsonb`,
      ),
    );
  }

  /** The places with these ids, deleted ones missing. */
  async findByIds(db: AppDatabase, ids: readonly string[]): Promise<Map<string, LocationWithAsset>> {
    if (ids.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(locations.id, [...ids]), isNull(locations.deletedAt)),
    );

    return new Map(rows.map((row) => [row.location.id, row]));
  }

  /** Location ids by asset id; assets without an active location are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: locations.id, assetId: locations.assetId })
      .from(locations)
      .where(and(inArray(locations.assetId, [...assetIds]), isNull(locations.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  /** Share-locks the row until the transaction ends: its kind and parent stay as read. */
  async lockShared(db: AppDatabase, locationId: string): Promise<void> {
    await db.select({ id: locations.id }).from(locations).where(eq(locations.id, locationId)).for("share");
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ location: locations, asset: assets })
        .from(locations)
        .innerJoin(assets, and(eq(assets.id, locations.assetId), isNull(assets.deletedAt))),
    );
  }
}
