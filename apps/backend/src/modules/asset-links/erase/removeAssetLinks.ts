import { inArray, or } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { assetLinks } from "#src/modules/asset-links/domain/entities/AssetLinksTable";
import { ASSET_LINK_ENTITY_TYPE } from "#src/modules/asset-links/history/TrackedAssetLink";

/**
 * Deletes every link from or to assets deleted for good (`AccountErasure.removeAssets`); links to
 * them hang off other content, so their history goes by link.
 */
export function assetLinkRemoval(history: HistoryPort) {
  return async (tx: AppDatabase, assetIds: readonly string[]): Promise<void> => {
    const ids = [...assetIds];
    const removed = await tx
      .delete(assetLinks)
      .where(or(inArray(assetLinks.sourceAssetId, ids), inArray(assetLinks.targetAssetId, ids)))
      .returning({ id: assetLinks.id });

    await history.deleteHistoryOf(tx, ASSET_LINK_ENTITY_TYPE, removed.map((link) => link.id));
  };
}
