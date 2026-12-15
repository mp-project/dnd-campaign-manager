import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateFeatSchema } from "#src/modules/feats/domain/dto/CreateFeatDto";
import type { FeatsService } from "#src/modules/feats/service/FeatsService";
import type { CreateFeatUseCase } from "#src/modules/feats/useCase/CreateFeatUseCase";
import type { UpdateFeatUseCase } from "#src/modules/feats/useCase/UpdateFeatUseCase";

const FIELDS = Object.keys(CreateFeatSchema.shape);

const example: ImportRecord = {
  asset: { title: "Wachsamer Blick", summary: "Nichts entgeht dir", status: "ACTIVE" },
  tags: [],
  code: "wachsamer-blick",
  category: "GENERAL",
  description: "Du bemerkst, was andere übersehen.",
  minimumCharacterLevel: 4,
  prerequisites: null,
  repeatability: { mode: "ONCE" },
  choices: [],
  featureGrants: [],
};

/** Feats of `feats.json`; prerequisites and grants name content by id, remapped here. */
export function registerFeatImport(
  importExport: ImportExportModuleDependencies,
  service: FeatsService,
  useCases: { create: CreateFeatUseCase; update: UpdateFeatUseCase },
): void {
  importExport.imports.registerType(
    ruleImportType({
      module: "feats",
      file: "feats",
      assetType: "FEAT",
      schema: CreateFeatSchema,
      example,
      fields: () => FIELDS,
      ids: { featureAssetId: ["FEATURE"], targetFeatureAssetId: ["FEATURE"], linkedAssetId: RULE_ASSET_TYPES, assetId: RULE_ASSET_TYPES },
      takenCodes: (db, campaignId, base) => service.repository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          featId: found.feat.id,
          command: { ...fields, expectedVersion: found.feat.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
