import { and, asc, eq, inArray, isNull, max } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { locationMarkers, locationPositions } from "#src/modules/locations/domain/entities/LocationMapTables";

export type LocationPositionRow = typeof locationPositions.$inferSelect;
export type LocationMarkerRow = typeof locationMarkers.$inferSelect;
type LocationMapView = LocationPositionRow["view"];

/** Positions and markers only change through the history; this reads them. */
export class LocationMapRepository {
  /** The positions of one view of a campaign, also of places taken off it (`x`/`y` null). */
  async listPositions(db: AppDatabase, campaignId: string, view: LocationMapView): Promise<LocationPositionRow[]> {
    return db
      .select()
      .from(locationPositions)
      .where(
        and(
          eq(locationPositions.campaignId, campaignId),
          eq(locationPositions.view, view),
        ),
      )
      .orderBy(asc(locationPositions.locationId));
  }

  /** The position rows of these places in one view, by place. */
  async findPositions(
    db: AppDatabase,
    view: LocationMapView,
    locationIds: readonly string[],
  ): Promise<Map<string, LocationPositionRow>> {
    if (locationIds.length === 0) return new Map();

    const rows = await db
      .select()
      .from(locationPositions)
      .where(
        and(
          eq(locationPositions.view, view),
          inArray(locationPositions.locationId, [...locationIds]),
        ),
      );

    return new Map(rows.map((row) => [row.locationId, row]));
  }

  /** The active markers of a place, by number. */
  async listMarkers(db: AppDatabase, locationId: string): Promise<LocationMarkerRow[]> {
    return db
      .select()
      .from(locationMarkers)
      .where(and(eq(locationMarkers.locationId, locationId), isNull(locationMarkers.deletedAt)))
      .orderBy(asc(locationMarkers.number));
  }

  async findMarker(db: AppDatabase, markerId: string): Promise<LocationMarkerRow | null> {
    const [row] = await db
      .select()
      .from(locationMarkers)
      .where(and(eq(locationMarkers.id, markerId), isNull(locationMarkers.deletedAt)));

    return row ?? null;
  }

  /**
   * The highest number any marker of the place ever carried, removed ones too: numbers are never
   * handed out twice, so undoing a removal can't collide with a newer marker. 0 without markers.
   */
  async findHighestMarkerNumber(db: AppDatabase, locationId: string): Promise<number> {
    const [row] = await db
      .select({ highest: max(locationMarkers.number) })
      .from(locationMarkers)
      .where(eq(locationMarkers.locationId, locationId));

    return row?.highest ?? 0;
  }
}
