import { and, asc, eq, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import {
  storylines,
  storylineSectionPositions,
  storylineSections,
} from "#src/modules/storylines/domain/entities/StorylinesTable";

export type StorylineRow = typeof storylines.$inferSelect;
export type StorylineSectionRow = typeof storylineSections.$inferSelect;
type StorylineSectionPositionRow = typeof storylineSectionPositions.$inferSelect;

/** A storyline with its asset, which holds name, summary and status. */
export type StorylineWithAsset = { storyline: StorylineRow; asset: AssetRow };

/** A scene with its asset. */
export type StorylineSectionWithAsset = { section: StorylineSectionRow; asset: AssetRow };

/** Rows only change through the history; reads join the asset they belong to. */
export class StorylinesRepository {
  /**
   * Scenes and storylines of the campaign naming a playlist or sound in their music fields
   * (deleted ones left out), as `{ assetId, type }` for the music's "Kommt vor in".
   */
  async listNamingMusic(db: AppDatabase, input: { campaignId: string; assetId: string }): Promise<{ assetId: string; type: string }[]> {
    const [sections, lines] = await Promise.all([
      db
        .select({
          assetId: storylineSections.assetId,
          playlist: sql<boolean>`${storylineSections.playlistAssetId} = ${input.assetId}`,
          ambience: sql<boolean>`${input.assetId} = any(${storylineSections.ambienceAssetIds})`,
        })
        .from(storylineSections)
        .where(
          and(
            eq(storylineSections.campaignId, input.campaignId),
            isNull(storylineSections.deletedAt),
            or(
              eq(storylineSections.playlistAssetId, input.assetId),
              sql`${input.assetId} = any(${storylineSections.ambienceAssetIds})`,
            ),
          ),
        ),
      db
        .select({ assetId: storylines.assetId })
        .from(storylines)
        .where(
          and(
            eq(storylines.campaignId, input.campaignId),
            isNull(storylines.deletedAt),
            eq(storylines.playlistAssetId, input.assetId),
          ),
        ),
    ]);

    return [
      ...lines.map((row) => ({ assetId: row.assetId, type: "STORYLINE_PLAYLIST" })),
      ...sections.map((row) => ({
        assetId: row.assetId,
        type: row.playlist ? "STORYLINE_SECTION_PLAYLIST" : "STORYLINE_SECTION_AMBIENCE",
      })),
    ];
  }

  async findStorylineById(db: AppDatabase, storylineId: string): Promise<StorylineWithAsset | null> {
    const [row] = await this.selectStorylines(db).where(and(eq(storylines.id, storylineId), isNull(storylines.deletedAt)));

    return row ?? null;
  }

  async findStorylinesByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, StorylineWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectStorylines(db).where(
      and(inArray(storylines.assetId, [...assetIds]), isNull(storylines.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The storylines of a campaign `where` (a condition on their asset) lets through, by name. */
  async listStorylines(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined },
  ): Promise<StorylineWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    return this.selectStorylines(db)
      .where(
        and(
          eq(storylines.campaignId, filter.campaignId),
          isNull(storylines.deletedAt),
          filter.where,
          filter.assetIds ? inArray(storylines.assetId, [...filter.assetIds]) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(storylines.id));
  }

  /** Storyline ids by asset id; assets without an active storyline are missing. */
  async findStorylineIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: storylines.id, assetId: storylines.assetId })
      .from(storylines)
      .where(and(inArray(storylines.assetId, [...assetIds]), isNull(storylines.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  /**
   * Locks the storyline's row: `update` while the storyline or one of its scenes is written (rules
   * between scenes, one start, conditions naming another scene's outcomes, hold only when scene
   * writes wait for each other), `share` while only the canvas layout is saved. Always taken before
   * any asset, so writes of one storyline and its scenes wait for each other in one order.
   */
  async lockStoryline(db: AppDatabase, storylineId: string, mode: "share" | "update"): Promise<void> {
    await db.select({ id: storylines.id }).from(storylines).where(eq(storylines.id, storylineId)).for(mode);
  }

  async findSectionById(db: AppDatabase, sectionId: string): Promise<StorylineSectionWithAsset | null> {
    const [row] = await this.selectSections(db).where(
      and(eq(storylineSections.id, sectionId), isNull(storylineSections.deletedAt)),
    );

    return row ?? null;
  }

  async findSectionsByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, StorylineSectionWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectSections(db).where(
      and(inArray(storylineSections.assetId, [...assetIds]), isNull(storylineSections.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** Every scene of the storylines (archived ones too), by name. */
  async listSectionsOf(db: AppDatabase, storylineIds: readonly string[]): Promise<StorylineSectionWithAsset[]> {
    if (storylineIds.length === 0) {
      return [];
    }

    return this.selectSections(db)
      .where(and(inArray(storylineSections.storylineId, [...storylineIds]), isNull(storylineSections.deletedAt)))
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(storylineSections.id));
  }

  /**
   * The scenes of a campaign `where` (a condition on their asset) lets through, by name.
   * `involvedAssetId`: at that place, or with a step (also a variant's) naming that place, person or encounter.
   */
  async listSections(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined; involvedAssetId?: string | undefined },
  ): Promise<StorylineSectionWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    const involved = filter.involvedAssetId;

    return this.selectSections(db)
      .where(
        and(
          eq(storylineSections.campaignId, filter.campaignId),
          isNull(storylineSections.deletedAt),
          filter.where,
          filter.assetIds ? inArray(storylineSections.assetId, [...filter.assetIds]) : undefined,
          involved
            ? or(
                eq(storylineSections.locationAssetId, involved),
                sql`${storylineSections.steps} @> ${JSON.stringify([{ locationAssetId: involved }])}::jsonb`,
                sql`${storylineSections.steps} @> ${JSON.stringify([{ npcAssetId: involved }])}::jsonb`,
                sql`${storylineSections.steps} @> ${JSON.stringify([{ encounterAssetId: involved }])}::jsonb`,
                sql`${storylineSections.variants} @> ${JSON.stringify([{ steps: [{ locationAssetId: involved }] }])}::jsonb`,
                sql`${storylineSections.variants} @> ${JSON.stringify([{ steps: [{ npcAssetId: involved }] }])}::jsonb`,
                sql`${storylineSections.variants} @> ${JSON.stringify([{ steps: [{ encounterAssetId: involved }] }])}::jsonb`,
              )
            : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(storylineSections.id));
  }

  /** Scene ids with their storyline by asset id; assets without an active scene are missing. */
  async findSectionIdsByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, { id: string; storylineId: string }>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: storylineSections.id, assetId: storylineSections.assetId, storylineId: storylineSections.storylineId })
      .from(storylineSections)
      .where(and(inArray(storylineSections.assetId, [...assetIds]), isNull(storylineSections.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, { id: row.id, storylineId: row.storylineId }]));
  }

  /** The campaign's storylines that aren't archived, for looking through their connections. */
  async listActiveStorylinesOfCampaign(db: AppDatabase, campaignId: string): Promise<StorylineWithAsset[]> {
    return this.selectStorylines(db)
      .where(and(eq(storylines.campaignId, campaignId), isNull(storylines.deletedAt), ne(assets.status, "ARCHIVED")))
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(storylines.id));
  }

  /** Ends (not deleted, not archived) of the campaign whose story goes on in the storyline of that asset, by name. */
  async listEndsLeadingInto(db: AppDatabase, storylineAssetId: string): Promise<StorylineSectionWithAsset[]> {
    return this.selectSections(db)
      .where(
        and(
          eq(storylineSections.nextStorylineAssetId, storylineAssetId),
          isNull(storylineSections.deletedAt),
          ne(assets.status, "ARCHIVED"),
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(storylineSections.id));
  }

  /** Where the storyline's scenes (not deleted) lie on its canvases, by scene id. */
  async listPositionsOf(db: AppDatabase, storylineId: string): Promise<StorylineSectionPositionRow[]> {
    return db
      .select({ position: storylineSectionPositions })
      .from(storylineSectionPositions)
      .innerJoin(storylineSections, eq(storylineSections.id, storylineSectionPositions.sectionId))
      .where(and(eq(storylineSections.storylineId, storylineId), isNull(storylineSections.deletedAt)))
      .orderBy(asc(storylineSectionPositions.view), asc(storylineSectionPositions.sectionId))
      .then((rows) => rows.map((row) => row.position));
  }

  /** Stores the places of scenes on one canvas: new ones are added, known ones moved (no versions). */
  async upsertPositions(
    db: AppDatabase,
    rows: readonly Omit<StorylineSectionPositionRow, "updatedAt">[],
  ): Promise<void> {
    if (rows.length === 0) return;

    await db
      .insert(storylineSectionPositions)
      .values([...rows])
      .onConflictDoUpdate({
        target: [storylineSectionPositions.sectionId, storylineSectionPositions.view],
        set: { x: sql`excluded.x`, y: sql`excluded.y`, updatedAt: sql`now()` },
      });
  }

  /** A scene deleted for good leaves no layout behind (its row stays soft-deleted). */
  async deletePositionsOfSection(db: AppDatabase, sectionId: string): Promise<void> {
    await db.delete(storylineSectionPositions).where(eq(storylineSectionPositions.sectionId, sectionId));
  }

  private selectStorylines(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ storyline: storylines, asset: assets })
        .from(storylines)
        .innerJoin(assets, and(eq(assets.id, storylines.assetId), isNull(assets.deletedAt))),
    );
  }

  private selectSections(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ section: storylineSections, asset: assets })
        .from(storylineSections)
        .innerJoin(assets, and(eq(assets.id, storylineSections.assetId), isNull(assets.deletedAt))),
    );
  }
}
