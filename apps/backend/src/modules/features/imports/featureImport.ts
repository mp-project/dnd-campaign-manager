import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateFeatureSchema } from "#src/modules/features/domain/dto/CreateFeatureDto";
import type { FeaturesService } from "#src/modules/features/service/FeaturesService";
import type { CreateFeatureUseCase } from "#src/modules/features/useCase/CreateFeatureUseCase";
import type { UpdateFeatureUseCase } from "#src/modules/features/useCase/UpdateFeatureUseCase";

const FIELDS = Object.keys(CreateFeatureSchema.shape);

const example: ImportRecord = {
  asset: { title: "Wachsamkeit", summary: "Du wirst nicht überrascht", status: "ACTIVE" },
  tags: [],
  code: "wachsamkeit",
  featureType: "PASSIVE",
  description: "Solange du bei Bewusstsein bist, kannst du nicht überrascht werden.",
};

/**
 * Features of `features.json`, only as part of a whole campaign (the classes, species and feats
 * granting them come along). Choices, effects and `supersedes` name content by id, remapped here.
 */
export function registerFeatureImport(
  importExport: ImportExportModuleDependencies,
  service: FeaturesService,
  useCases: { create: CreateFeatureUseCase; update: UpdateFeatureUseCase },
): void {
  importExport.imports.registerType({
    ...ruleImportType({
      module: "features",
      file: "features",
      assetType: "FEATURE",
      schema: CreateFeatureSchema,
      example,
      fields: () => FIELDS,
      ids: { targetAssetId: ["FEATURE"], targetFeatureAssetId: ["FEATURE"], featureAssetId: ["FEATURE"], linkedAssetId: RULE_ASSET_TYPES, assetId: RULE_ASSET_TYPES },
      // Only written into a new campaign, where the export's codes are free.
      takenCodes: async () => [],
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          featureId: found.feature.id,
          command: { ...fields, expectedVersion: found.feature.version, expectedAssetVersion: found.asset.version },
        }),
    }),
    campaignOnly: true,
  });
}
