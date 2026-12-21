import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets, type AssetRow, shownTitle, translatedContent } from "#src/modules/assets/index";
import { characters } from "#src/modules/characters/domain/entities/CharactersTable";

export type CharacterRow = typeof characters.$inferSelect;

/** A character with its asset, which holds name, summary and status. */
export type CharacterWithAsset = { character: CharacterRow; asset: AssetRow };

type CharacterListFilter = {
  /** Which characters, as a condition on their asset (`ContentAccess.listWhere`). */
  where: SQL;
  playerId?: string | undefined;
  assetId?: string | undefined;
};

/** Character rows only change through the history; reads join the asset they belong to. */
export class CharactersRepository {
  async findById(db: AppDatabase, characterId: string): Promise<CharacterWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(characters.id, characterId), isNull(characters.deletedAt)));

    return row ?? null;
  }

  async findByAssetId(db: AppDatabase, assetId: string): Promise<CharacterWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(characters.assetId, assetId), isNull(characters.deletedAt)));

    return row ?? null;
  }

  /** Names (the asset's title) of the campaign's characters among the ids; missing ones left out. */
  async findNamesByIds(db: AppDatabase, campaignId: string, characterIds: readonly string[]): Promise<Map<string, string>> {
    if (characterIds.length === 0) return new Map();

    const rows = await db
      .select({ id: characters.id, name: shownTitle() })
      .from(characters)
      .innerJoin(assets, eq(assets.id, characters.assetId))
      .where(and(eq(characters.campaignId, campaignId), inArray(characters.id, [...characterIds]), isNull(characters.deletedAt)));

    return new Map(rows.map((row) => [row.id, row.name]));
  }

  /** Character ids by asset id; assets without an active character are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) return new Map();

    const rows = await db
      .select({ id: characters.id, assetId: characters.assetId })
      .from(characters)
      .where(and(inArray(characters.assetId, [...assetIds]), isNull(characters.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  /** The active characters of the campaign, by name. */
  listActive(db: AppDatabase, campaignId: string): Promise<CharacterWithAsset[]> {
    return this.list(db, campaignId, { where: eq(assets.status, "ACTIVE") });
  }

  /** Every character of the campaign the filter lets through, by name. */
  async list(db: AppDatabase, campaignId: string, filter: CharacterListFilter): Promise<CharacterWithAsset[]> {
    return this.selectWithAsset(db)
      .where(
        and(
          eq(characters.campaignId, campaignId),
          isNull(characters.deletedAt),
          filter.where,
          filter.playerId ? eq(characters.playerId, filter.playerId) : undefined,
          filter.assetId ? eq(characters.assetId, filter.assetId) : undefined,
        ),
      )
      .orderBy(asc(sql`lower(${shownTitle()})`), asc(characters.id));
  }

  /** Every character asset of the campaign, as a select of `id`: members read them all (as a short view). */
  campaignAssetIdsQuery(campaignId: string): SQL {
    return sql`select ${characters.assetId} as id from ${characters}
      where ${characters.campaignId} = ${campaignId} and ${characters.deletedAt} is null`;
  }

  /**
   * Asset ids of the characters a member writes as author: their player's, an unassigned one its
   * creator's (`CharactersService.authorOf` for one row), as a select of `id`.
   */
  authoredAssetIdsQuery(campaignId: string, viewerId: string): SQL {
    return sql`select ${characters.assetId} as id from ${characters}
      inner join ${assets} on ${assets.id} = ${characters.assetId}
      where ${characters.campaignId} = ${campaignId} and ${characters.deletedAt} is null
        and coalesce(${characters.playerId}, ${assets.createdBy}) = ${viewerId}`;
  }

  /** No asset, as a select of `id` (nothing of a character is private to one member). */
  noAssetIdsQuery(): SQL {
    return sql`select ${characters.assetId} as id from ${characters} where false`;
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ character: characters, asset: assets })
        .from(characters)
        .innerJoin(assets, and(eq(assets.id, characters.assetId), isNull(assets.deletedAt))),
    );
  }
}
