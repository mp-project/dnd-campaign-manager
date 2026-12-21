import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { AssetTranslationBaseSchema } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import { assetTranslations } from "#src/modules/assets/domain/entities/AssetsTable";
import type { AssetTranslationRow } from "#src/modules/assets/domain/repository/AssetTranslationsRepository";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/history/TrackedAsset";

export const ASSET_TRANSLATION_ENTITY_TYPE = "assetTranslation";

type TrackedAssetTranslationDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Content members write themselves: who reads and undoes the history of its translations. */
  authorOf(assetId: string, db: AppDatabase): Promise<string | null>;
  historyOwner(assetId: string, db: AppDatabase): Promise<string | null>;
  /** Undoing and restoring must not change translations of archived content either. */
  assertAssetChangeable(assetId: string, db: AppDatabase): Promise<void>;
};

/** History rules of a translation: a child of its content, for whoever may change that. */
export function createTrackedAssetTranslation(deps: TrackedAssetTranslationDeps) {
  return defineTrackedEntity({
    type: ASSET_TRANSLATION_ENTITY_TYPE,
    table: assetTranslations,
    baseSchema: AssetTranslationBaseSchema,
    campaignId: (row) => row.campaignId,
    kind: (row) => row.language,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    // Other words for the same content: its values and references stay as they are.
    contentOfRoot: false,
    access: campaignHistoryAccess<AssetTranslationRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
      ownedByPlayer: async (row, actorId, db) => (await deps.authorOf(row.assetId, db)) === actorId,
      privateTo: (row, db) => deps.historyOwner(row.assetId, db),
    }),
    fields: {
      title: field.value(),
      summary: field.value(),
      texts: field.value(),
      // Set once when the translation is added.
      campaignId: field.ignore(),
      assetId: field.ignore(),
      language: field.ignore(),
    },
    guard: async (next, _current, db) => {
      if (!next.deletedAt) await deps.assertAssetChangeable(next.assetId, db);
    },
  });
}

export type TrackedAssetTranslation = ReturnType<typeof createTrackedAssetTranslation>;
