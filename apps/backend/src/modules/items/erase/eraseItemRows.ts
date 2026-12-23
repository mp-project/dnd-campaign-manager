import { eq, inArray } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { itemInstanceKnowledge, itemInstances } from "#src/modules/items/domain/entities/ItemsTable";
import { ITEM_INSTANCE_ENTITY_TYPE, ITEM_KNOWLEDGE_ENTITY_TYPE } from "#src/modules/items/history/TrackedItem";

/** Deletes what assets deleted for good carried, with its history (`AccountErasure.removeAssets`). */
export function itemInstanceRemoval(history: HistoryPort) {
  return async (tx: AppDatabase, assetIds: readonly string[]): Promise<void> => {
    const owned = await tx
      .select({ id: itemInstances.id })
      .from(itemInstances)
      .where(inArray(itemInstances.ownerAssetId, [...assetIds]));
    const instanceIds = owned.map((instance) => instance.id);

    if (instanceIds.length === 0) return;

    const knowledge = await tx
      .delete(itemInstanceKnowledge)
      .where(inArray(itemInstanceKnowledge.instanceId, instanceIds))
      .returning({ id: itemInstanceKnowledge.id });

    await tx.delete(itemInstances).where(inArray(itemInstances.id, instanceIds));
    await history.deleteHistoryOf(tx, ITEM_KNOWLEDGE_ENTITY_TYPE, knowledge.map((row) => row.id));
    await history.deleteHistoryOf(tx, ITEM_INSTANCE_ENTITY_TYPE, instanceIds);
  };
}

/** Deletes what a deleted account knew about items in other campaigns (`AccountErasure`). */
export function itemKnowledgeErasure(history: HistoryPort) {
  return async (tx: AppDatabase, accountId: string): Promise<void> => {
    const removed = await tx
      .delete(itemInstanceKnowledge)
      .where(eq(itemInstanceKnowledge.userId, accountId))
      .returning({ id: itemInstanceKnowledge.id });

    await history.deleteHistoryOf(tx, ITEM_KNOWLEDGE_ENTITY_TYPE, removed.map((row) => row.id));
  };
}
