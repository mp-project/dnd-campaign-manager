import { inArray } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { assetRulesets, assets, assetTranslations } from "#src/modules/assets/domain/entities/AssetsTable";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/history/TrackedAsset";

/**
 * Deletes single assets for good with their history (`AccountErasure.removeAssets`), after the
 * modules built on them removed their rows. References and shares go with them (cascade).
 */
export function assetRemoval(history: HistoryPort) {
  return async (tx: AppDatabase, assetIds: readonly string[]): Promise<void> => {
    const ids = [...assetIds];

    await history.deleteHistoryOf(tx, ASSET_ENTITY_TYPE, ids);
    await tx.delete(assetRulesets).where(inArray(assetRulesets.assetId, ids));
    await tx.delete(assetTranslations).where(inArray(assetTranslations.assetId, ids));
    await tx.delete(assets).where(inArray(assets.id, ids));
  };
}
