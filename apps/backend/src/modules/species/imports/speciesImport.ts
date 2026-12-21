import { z } from "zod";

import {
  type ImportExportModuleDependencies,
  type ImportRecord,
  RULE_ASSET_TYPES,
  ruleImportType,
} from "#src/modules/import-export/index";
import { CreateSpeciesSchema, CreateSpeciesVariantSchema } from "#src/modules/species/domain/dto/CreateSpeciesDto";
import type { SpeciesService } from "#src/modules/species/service/SpeciesService";
import type { CreateSpeciesUseCase } from "#src/modules/species/useCase/CreateSpeciesUseCase";
import type { CreateSpeciesVariantUseCase } from "#src/modules/species/useCase/CreateSpeciesVariantUseCase";
import type { UpdateSpeciesUseCase } from "#src/modules/species/useCase/UpdateSpeciesUseCase";
import type { UpdateSpeciesVariantUseCase } from "#src/modules/species/useCase/UpdateSpeciesVariantUseCase";

const SPECIES_FIELDS = Object.keys(CreateSpeciesSchema.shape);
const VARIANT_FIELDS = Object.keys(CreateSpeciesVariantSchema.shape);
const IDS = {
  featureAssetId: ["FEATURE"],
  targetFeatureAssetId: ["FEATURE"],
  linkedAssetId: RULE_ASSET_TYPES,
  assetId: RULE_ASSET_TYPES,
};

const speciesExample: ImportRecord = {
  asset: { title: "Flusselfen", summary: "Leben an den Ufern", status: "ACTIVE" },
  tags: [],
  code: "flusselfen",
  creatureType: "HUMANOID",
  lifespanMode: "RULESET_DEFAULT",
  sizeOptions: [{ size: "MEDIUM", isDefault: true }],
  movementModes: [{ mode: "WALK", distanceFeet: 30, isBase: true }],
};

const variantExample: ImportRecord = {
  asset: { title: "Nebelufer", summary: "Aus den Auen", status: "ACTIVE" },
  tags: [],
  code: "nebelufer",
  speciesId: "00000000-0000-4000-8000-000000000000",
  variantGroupCode: "herkunft",
};

/** A variant with its species (a row of `species.json` or a global species of this installation). */
const VariantImportSchema = z.object({ speciesId: z.uuid(), variant: CreateSpeciesVariantSchema });

/**
 * Species of `species.json` and their variants of `species-variants.json`, only as part of a whole
 * campaign (with the features they grant).
 */
export function registerSpeciesImport(
  importExport: ImportExportModuleDependencies,
  service: SpeciesService,
  useCases: {
    create: CreateSpeciesUseCase;
    update: UpdateSpeciesUseCase;
    createVariant: CreateSpeciesVariantUseCase;
    updateVariant: UpdateSpeciesVariantUseCase;
  },
): void {
  importExport.imports.registerType({
    ...ruleImportType({
      module: "species",
      file: "species",
      assetType: "SPECIES",
      schema: CreateSpeciesSchema,
      example: speciesExample,
      fields: () => SPECIES_FIELDS,
      ids: IDS,
      takenCodes: (db, campaignId, base) => service.repository.listCampaignCodesLike(db, { campaignId, base }),
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      rowIdsOf: async (db, assetIds) =>
        new Map([...(await service.repository.findByAssetIds(db, assetIds))].map(([assetId, found]) => [assetId, found.species.id])),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          speciesId: found.species.id,
          command: { ...fields, expectedVersion: found.species.version, expectedAssetVersion: found.asset.version },
        }),
    }),
    campaignOnly: true,
  });

  // The variant's own fields, remapped like any rule content; its species goes beside them.
  const variant = ruleImportType({
    module: "species",
    file: "species-variants",
    assetType: "SPECIES_VARIANT",
    schema: CreateSpeciesVariantSchema,
    example: variantExample,
    fields: () => VARIANT_FIELDS,
    ids: IDS,
    takenCodes: async () => [],
    create: { execute: () => Promise.reject(new Error("Variants are created with their species")) },
    find: async () => undefined,
    update: async () => undefined,
  });

  importExport.imports.registerType({
    module: "species",
    file: "species-variants",
    assetType: "SPECIES_VARIANT",
    schema: VariantImportSchema,
    example: variantExample,
    campaignOnly: true,
    recordSchema: z.strictObject({ ...CreateSpeciesVariantSchema.shape, speciesId: z.uuid() }),
    toCommand: (record, refs) => {
      const inFile = refs.related("species", (candidate) => candidate.id === record.speciesId);

      return {
        speciesId: inFile ? refs.rowIn("species", "speciesId", record.speciesId) : record.speciesId,
        variant: variant.toCommand(record, refs),
      };
    },
    async create(writer, command) {
      const created = await useCases.createVariant.execute(writer.context, {
        campaignId: writer.campaignId,
        speciesId: command.speciesId,
        command: command.variant,
      });

      return { assetId: created.assetId, id: created.id };
    },
    async update(writer, assetId, command) {
      const found = (await service.repository.findVariantsByAssetIds(writer.db, [assetId])).get(assetId);

      if (!found) return;
      const fields: Partial<typeof command.variant> = { ...command.variant };

      delete fields.status;
      delete fields.code;

      await useCases.updateVariant.execute(writer.context, {
        campaignId: writer.campaignId,
        speciesId: found.variant.speciesId,
        variantId: found.variant.id,
        command: { ...fields, expectedVersion: found.variant.version, expectedAssetVersion: found.asset.version },
      });
    },
  });
}
