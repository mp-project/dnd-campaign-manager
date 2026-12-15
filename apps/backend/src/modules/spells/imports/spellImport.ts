import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateSpellListSchema, CreateSpellSchema } from "#src/modules/spells/domain/dto/CreateSpellDto";
import type { SpellsService } from "#src/modules/spells/service/SpellsService";
import type { CreateSpellListUseCase } from "#src/modules/spells/useCase/CreateSpellListUseCase";
import type { CreateSpellUseCase } from "#src/modules/spells/useCase/CreateSpellUseCase";
import type { UpdateSpellListUseCase } from "#src/modules/spells/useCase/UpdateSpellListUseCase";
import type { UpdateSpellUseCase } from "#src/modules/spells/useCase/UpdateSpellUseCase";

const SPELL_FIELDS = Object.keys(CreateSpellSchema.shape);
const LIST_FIELDS = Object.keys(CreateSpellListSchema.shape);

const spellExample: ImportRecord = {
  asset: { title: "Funkenregen", summary: "Ein Schauer heißer Funken", status: "ACTIVE" },
  tags: [],
  code: "funkenregen",
  level: 1,
  school: "EVOCATION",
  castingTimeType: "ACTION",
  rangeType: "DISTANCE",
  rangeDistance: 60,
  rangeUnit: "FEET",
  durationType: "INSTANTANEOUS",
  componentVerbal: true,
  componentSomatic: true,
  description: "Funken regnen auf einen Bereich herab.",
  spellListIds: [],
};

const listExample: ImportRecord = {
  asset: { title: "Zauber der Feuerschule", summary: "Was die Akademie lehrt", status: "ACTIVE" },
  tags: [],
  code: "feuerschule",
  description: null,
  spellIds: [],
};

/** Spells of `spells.json` and spell lists of `spell-lists.json`, each naming the other by id. */
export function registerSpellImports(
  importExport: ImportExportModuleDependencies,
  service: SpellsService,
  useCases: {
    create: CreateSpellUseCase;
    update: UpdateSpellUseCase;
    createList: CreateSpellListUseCase;
    updateList: UpdateSpellListUseCase;
  },
): void {
  importExport.imports.registerType(
    ruleImportType({
      module: "spells",
      file: "spells",
      assetType: "SPELL",
      schema: CreateSpellSchema,
      example: spellExample,
      fields: () => SPELL_FIELDS,
      ids: { spellListIds: ["SPELL_LIST"], linkedAssetId: RULE_ASSET_TYPES, assetId: RULE_ASSET_TYPES },
      takenCodes: (db, campaignId, base) => service.repository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          spellId: found.spell.id,
          command: { ...fields, expectedVersion: found.spell.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
  importExport.imports.registerType(
    ruleImportType({
      module: "spells",
      file: "spell-lists",
      assetType: "SPELL_LIST",
      schema: CreateSpellListSchema,
      example: listExample,
      fields: () => LIST_FIELDS,
      ids: { spellIds: ["SPELL"] },
      takenCodes: (db, campaignId, base) => service.listRepository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.createList,
      find: async (db, assetId) => (await service.listRepository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.updateList.execute(writer.context, {
          campaignId: writer.campaignId,
          spellListId: found.spellList.id,
          command: { ...fields, expectedVersion: found.spellList.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
