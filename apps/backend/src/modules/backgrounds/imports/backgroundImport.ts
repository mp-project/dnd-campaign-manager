import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateBackgroundSchema } from "#src/modules/backgrounds/domain/dto/CreateBackgroundDto";
import type { BackgroundsService } from "#src/modules/backgrounds/service/BackgroundsService";
import type { CreateBackgroundUseCase } from "#src/modules/backgrounds/useCase/CreateBackgroundUseCase";
import type { UpdateBackgroundUseCase } from "#src/modules/backgrounds/useCase/UpdateBackgroundUseCase";

const FIELDS = Object.keys(CreateBackgroundSchema.shape);

const example: ImportRecord = {
  asset: { title: "Hafenarbeiter", summary: "Aufgewachsen zwischen Kisten und Kränen", status: "ACTIVE" },
  tags: [],
  code: "hafenarbeiter",
  description: "Du kennst jeden Kai und jede Schänke am Hafen.",
  sections: [],
  proficiencyGrants: [],
  featGrants: [],
  featureGrants: [],
  equipmentOptions: [],
  promptTables: [],
};

/** Backgrounds of `backgrounds.json`; feats, features, tools and items are named by id. */
export function registerBackgroundImport(
  importExport: ImportExportModuleDependencies,
  service: BackgroundsService,
  useCases: { create: CreateBackgroundUseCase; update: UpdateBackgroundUseCase },
): void {
  importExport.imports.registerType(
    ruleImportType({
      module: "backgrounds",
      file: "backgrounds",
      assetType: "BACKGROUND",
      schema: CreateBackgroundSchema,
      example,
      fields: () => FIELDS,
      ids: {
        featureAssetId: ["FEATURE"],
        featAssetId: ["FEAT"],
        featAssetIds: ["FEAT"],
        itemAssetId: ["ITEM"],
        itemAssetIds: ["ITEM"],
        assetId: RULE_ASSET_TYPES,
      },
      takenCodes: (db, campaignId, base) => service.repository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          backgroundId: found.background.id,
          command: { ...fields, expectedVersion: found.background.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
