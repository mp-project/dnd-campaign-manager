import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateSubclassSchema } from "#src/modules/subclasses/domain/dto/CreateSubclassDto";
import type { SubclassesService } from "#src/modules/subclasses/service/SubclassesService";
import type { CreateSubclassUseCase } from "#src/modules/subclasses/useCase/CreateSubclassUseCase";
import type { UpdateSubclassUseCase } from "#src/modules/subclasses/useCase/UpdateSubclassUseCase";

const FIELDS = Object.keys(CreateSubclassSchema.shape);

const example: ImportRecord = {
  asset: { title: "Pfad der Wacht", summary: "Steht zwischen Gefahr und Gruppe", status: "ACTIVE" },
  tags: [],
  code: "pfad-der-wacht",
  classId: "00000000-0000-4000-8000-000000000000",
};

/**
 * Subclasses of `subclasses.json`, only as part of a whole campaign: `classId` names a class row
 * of `classes.json` (or a global class of this installation, kept as it is).
 */
export function registerSubclassImport(
  importExport: ImportExportModuleDependencies,
  service: SubclassesService,
  useCases: { create: CreateSubclassUseCase; update: UpdateSubclassUseCase },
): void {
  const type = ruleImportType({
    module: "subclasses",
    file: "subclasses",
    assetType: "SUBCLASS",
    schema: CreateSubclassSchema,
    example,
    fields: () => FIELDS,
    ids: {
      featureAssetId: ["FEATURE"],
      targetFeatureAssetId: ["FEATURE"],
      spellAssetId: ["SPELL"],
      spellListAssetId: ["SPELL_LIST"],
      linkedAssetId: RULE_ASSET_TYPES,
      assetId: RULE_ASSET_TYPES,
    },
    // Only written into a new campaign, where the export's codes are free.
    takenCodes: async () => [],
    create: useCases.create,
    find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
    update: (writer, found, fields) => {
      // The class is set once; an update never names it.
      const rest: Partial<typeof fields> = { ...fields };

      delete rest.classId;

      return useCases.update.execute(writer.context, {
        campaignId: writer.campaignId,
        subclassId: found.subclass.id,
        command: { ...rest, expectedVersion: found.subclass.version, expectedAssetVersion: found.asset.version },
      });
    },
  });

  importExport.imports.registerType({
    ...type,
    toCommand: (record, refs) => {
      const command = type.toCommand(record, refs) as Record<string, unknown>;
      const inFile = refs.related("classes", (candidate) => candidate.id === record.classId);

      return { ...command, classId: inFile ? refs.rowIn("classes", "classId", record.classId) : record.classId };
    },
    campaignOnly: true,
  });
}
