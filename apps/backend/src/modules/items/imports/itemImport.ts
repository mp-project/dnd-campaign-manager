import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateItemSchema, itemCreateFieldsOf } from "#src/modules/items/domain/dto/CreateItemDto";
import type { ItemsService } from "#src/modules/items/service/ItemsService";
import type { CreateItemUseCase } from "#src/modules/items/useCase/CreateItemUseCase";
import type { UpdateItemUseCase } from "#src/modules/items/useCase/UpdateItemUseCase";

const example: ImportRecord = {
  asset: { title: "Seil aus Hanf", summary: "50 Fuß, trägt drei Personen", status: "ACTIVE" },
  tags: ["Ausrüstung"],
  code: "seil-aus-hanf",
  category: "ADVENTURING_GEAR",
  description: "Ein festes Seil aus **Hanf**.",
  costAmount: 1,
  costCurrency: "GP",
  weight: 10,
  isStackable: false,
};

/** Items of `items.json`; exemplars (`item-instances`) belong to characters and stay behind. */
export function registerItemImport(
  importExport: ImportExportModuleDependencies,
  service: ItemsService,
  useCases: { create: CreateItemUseCase; update: UpdateItemUseCase },
): void {
  importExport.imports.registerType(
    ruleImportType({
      module: "items",
      file: "items",
      assetType: "ITEM",
      schema: CreateItemSchema,
      example,
      fields: (record) => itemCreateFieldsOf(record.category),
      ids: { featureAssetId: ["FEATURE"], spellAssetId: ["SPELL"], itemAssetIds: ["ITEM"] },
      takenCodes: (db, campaignId, base) => service.repository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          itemId: found.item.id,
          command: { ...fields, expectedVersion: found.item.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
