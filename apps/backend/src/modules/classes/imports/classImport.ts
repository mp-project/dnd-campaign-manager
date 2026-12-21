import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateClassSchema } from "#src/modules/classes/domain/dto/CreateClassDto";
import type { ClassesService } from "#src/modules/classes/service/ClassesService";
import type { CreateClassUseCase } from "#src/modules/classes/useCase/CreateClassUseCase";
import type { UpdateClassUseCase } from "#src/modules/classes/useCase/UpdateClassUseCase";

const FIELDS = Object.keys(CreateClassSchema.shape);

const example: ImportRecord = {
  asset: { title: "Wächter", summary: "Schützt die Gruppe", status: "ACTIVE" },
  tags: [],
  code: "waechter",
  hitDie: "D10",
  firstLevelHitPoints: 10,
  fixedHitPointsPerLevel: 6,
  subclassSelectionLevel: 3,
  primaryAbilities: { combinationMode: "ALL", abilities: ["con"] },
  choices: [
    {
      key: "subclass",
      level: 3,
      choiceType: "SUBCLASS",
      minimumSelections: 1,
      maximumSelections: 1,
      optionFilter: { assetTypes: ["SUBCLASS"] },
      displayOrder: 0,
    },
  ],
};

/**
 * Classes of `classes.json`, only as part of a whole campaign (with their features, subclasses and
 * spell lists). Grants, choices, equipment and spellcasting name content by id, remapped here.
 */
export function registerClassImport(
  importExport: ImportExportModuleDependencies,
  service: ClassesService,
  useCases: { create: CreateClassUseCase; update: UpdateClassUseCase },
): void {
  importExport.imports.registerType({
    ...ruleImportType({
      module: "classes",
      file: "classes",
      assetType: "CLASS",
      schema: CreateClassSchema,
      example,
      fields: () => FIELDS,
      ids: {
        featureAssetId: ["FEATURE"],
        targetFeatureAssetId: ["FEATURE"],
        itemAssetId: ["ITEM"],
        spellAssetId: ["SPELL"],
        spellListAssetId: ["SPELL_LIST"],
        linkedAssetId: RULE_ASSET_TYPES,
        assetId: RULE_ASSET_TYPES,
      },
      takenCodes: (db, campaignId, base) => service.repository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      rowIdsOf: async (db, assetIds) =>
        new Map([...(await service.repository.findByAssetIds(db, assetIds))].map(([assetId, found]) => [assetId, found.characterClass.id])),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          classId: found.characterClass.id,
          command: { ...fields, expectedVersion: found.characterClass.version, expectedAssetVersion: found.asset.version },
        }),
    }),
    campaignOnly: true,
  });
}
