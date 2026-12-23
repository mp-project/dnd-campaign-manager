import { inArray } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assetTags } from "#src/modules/tags/domain/entities/TagsTable";

/** Drops the tags of assets deleted for good (`AccountErasure.removeAssets`); the tags stay. */
export async function removeAssetTags(tx: AppDatabase, assetIds: readonly string[]): Promise<void> {
  await tx.delete(assetTags).where(inArray(assetTags.assetId, [...assetIds]));
}
