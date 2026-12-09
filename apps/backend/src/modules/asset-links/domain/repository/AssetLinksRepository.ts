import { and, asc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";

import { ascendingAfter } from "#core/db/keyset";
import type { AppDatabase } from "#core/db/pool";
import { decodeNumberCursor } from "#core/http/listResponse";
import { assetLinks } from "#src/modules/asset-links/domain/entities/AssetLinksTable";
import type { AssetLinkDirection } from "#src/modules/asset-links/domain/dto/RequestAssetLinkDto";

export type AssetLinkRow = typeof assetLinks.$inferSelect;

type AssetLinkListFilter = {
  campaignId: string;
  assetId: string;
  direction?: AssetLinkDirection | undefined;
  relationType?: string | undefined;
};

type AssetLinkPage = {
  items: AssetLinkRow[];
  hasMore: boolean;
};

/** Link rows only change through the history (`scope.create`, `scope.change`, `scope.softDelete`). */
export class AssetLinksRepository {
  async findById(db: AppDatabase, linkId: string): Promise<AssetLinkRow | null> {
    const [row] = await db
      .select()
      .from(assetLinks)
      .where(and(eq(assetLinks.id, linkId), isNull(assetLinks.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async listPage(
    db: AppDatabase,
    filter: AssetLinkListFilter & { limit: number; cursor?: string | undefined },
  ): Promise<AssetLinkPage> {
    const rows = await db
      .select()
      .from(assetLinks)
      .where(and(...this.buildWhere(filter), ascendingAfter(filter.cursor, decodeNumberCursor, assetLinks.sortOrder, assetLinks.id)))
      .orderBy(asc(assetLinks.sortOrder), asc(assetLinks.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  async listForAsset(db: AppDatabase, filter: AssetLinkListFilter): Promise<AssetLinkRow[]> {
    return db
      .select()
      .from(assetLinks)
      .where(and(...this.buildWhere(filter)))
      .orderBy(asc(assetLinks.sortOrder), asc(assetLinks.id));
  }

  /** Looks across campaigns, because a global asset can be the target in any of them. */
  async listIncomingOfTypes(
    db: AppDatabase,
    targetAssetId: string,
    relationTypes: readonly string[],
  ): Promise<AssetLinkRow[]> {
    if (relationTypes.length === 0) {
      return [];
    }

    return db
      .select()
      .from(assetLinks)
      .where(
        and(
          eq(assetLinks.targetAssetId, targetAssetId),
          inArray(assetLinks.relationType, [...relationTypes]),
          isNull(assetLinks.deletedAt),
        ),
      )
      .orderBy(asc(assetLinks.id));
  }

  /** The links of one relation from or to any of the assets, inside the campaign. */
  async listOfRelationAmong(
    db: AppDatabase,
    filter: { campaignId: string; assetIds: readonly string[]; relationType: string },
  ): Promise<AssetLinkRow[]> {
    if (filter.assetIds.length === 0) {
      return [];
    }

    return db
      .select()
      .from(assetLinks)
      .where(
        and(
          eq(assetLinks.campaignId, filter.campaignId),
          eq(assetLinks.relationType, filter.relationType),
          isNull(assetLinks.deletedAt),
          or(
            inArray(assetLinks.sourceAssetId, [...filter.assetIds]),
            inArray(assetLinks.targetAssetId, [...filter.assetIds]),
          ),
        ),
      )
      .orderBy(asc(assetLinks.sortOrder), asc(assetLinks.id));
  }

  /** Every link from or to the asset, across campaigns (a global asset can be linked in any of them). */
  async listAnyOfAsset(db: AppDatabase, assetId: string): Promise<AssetLinkRow[]> {
    return db
      .select()
      .from(assetLinks)
      .where(
        and(
          or(eq(assetLinks.sourceAssetId, assetId), eq(assetLinks.targetAssetId, assetId)),
          isNull(assetLinks.deletedAt),
        ),
      )
      .orderBy(asc(assetLinks.id));
  }

  private buildWhere(filter: AssetLinkListFilter): (SQL | undefined)[] {
    const outgoing = eq(assetLinks.sourceAssetId, filter.assetId);
    const incoming = eq(assetLinks.targetAssetId, filter.assetId);

    return [
      eq(assetLinks.campaignId, filter.campaignId),
      isNull(assetLinks.deletedAt),
      filter.direction === "outgoing"
        ? outgoing
        : filter.direction === "incoming"
          ? incoming
          : or(outgoing, incoming),
      filter.relationType ? eq(assetLinks.relationType, filter.relationType) : undefined,
    ];
  }
}
