import { SPECIES_TEXTS, SPECIES_VARIANT_TEXTS } from "#src/modules/species/domain/texts";
import type { FastifyInstance } from "fastify";

import { registerSpeciesImport } from "#src/modules/species/imports/speciesImport";
import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import {
  FEATURES_MODULE_DEPENDENCIES,
  type FeaturesModuleDependencies,
} from "#src/modules/features/index";
import {
  RULESET_MODULE_DEPENDENCIES,
  type RulesetModuleDependencies,
} from "#src/modules/ruleset/index";
import { SpeciesRepository } from "#src/modules/species/domain/repository/SpeciesRepository";
import { SPECIES_ASSET_ACTIONS } from "#src/modules/species/history/TrackedSpecies";
import { CreateSpeciesController } from "#src/modules/species/http/controller/CreateSpeciesController";
import { CreateSpeciesVariantController } from "#src/modules/species/http/controller/CreateSpeciesVariantController";
import { DeleteSpeciesController } from "#src/modules/species/http/controller/DeleteSpeciesController";
import { DeleteSpeciesVariantController } from "#src/modules/species/http/controller/DeleteSpeciesVariantController";
import { PurgeSpeciesVariantController } from "#src/modules/species/http/controller/PurgeSpeciesVariantController";
import { GetSpeciesController } from "#src/modules/species/http/controller/GetSpeciesController";
import { GetSpeciesCreationOptionsController } from "#src/modules/species/http/controller/GetSpeciesCreationOptionsController";
import { GetSpeciesFeaturesController } from "#src/modules/species/http/controller/GetSpeciesFeaturesController";
import { GetSpeciesUsagesController } from "#src/modules/species/http/controller/GetSpeciesUsagesController";
import { GetSpeciesVariantController } from "#src/modules/species/http/controller/GetSpeciesVariantController";
import { ListCampaignSpeciesController } from "#src/modules/species/http/controller/ListCampaignSpeciesController";
import { ListSpeciesCatalogController } from "#src/modules/species/http/controller/ListSpeciesCatalogController";
import { ListSpeciesVariantsController } from "#src/modules/species/http/controller/ListSpeciesVariantsController";
import { ResolveSpeciesSelectionController } from "#src/modules/species/http/controller/ResolveSpeciesSelectionController";
import { RestoreSpeciesController } from "#src/modules/species/http/controller/RestoreSpeciesController";
import { RestoreSpeciesVariantController } from "#src/modules/species/http/controller/RestoreSpeciesVariantController";
import { UpdateSpeciesController } from "#src/modules/species/http/controller/UpdateSpeciesController";
import { UpdateSpeciesVariantController } from "#src/modules/species/http/controller/UpdateSpeciesVariantController";
import { ValidateSpeciesController } from "#src/modules/species/http/controller/ValidateSpeciesController";
import { ValidateSpeciesVariantController } from "#src/modules/species/http/controller/ValidateSpeciesVariantController";
import { registerSpeciesRoutes } from "#src/modules/species/http/routes/v1/SpeciesRoutes";
import { speciesPermissionDefinitions } from "#src/modules/species/permissions/SpeciesPermissions";
import { SpeciesSelectionService } from "#src/modules/species/service/SpeciesSelectionService";
import { SpeciesService } from "#src/modules/species/service/SpeciesService";
import { SpeciesVariantsService } from "#src/modules/species/service/SpeciesVariantsService";
import { CreateSpeciesUseCase } from "#src/modules/species/useCase/CreateSpeciesUseCase";
import { CreateSpeciesVariantUseCase } from "#src/modules/species/useCase/CreateSpeciesVariantUseCase";
import { DeleteSpeciesUseCase } from "#src/modules/species/useCase/DeleteSpeciesUseCase";
import { DeleteSpeciesVariantUseCase } from "#src/modules/species/useCase/DeleteSpeciesVariantUseCase";
import { PurgeSpeciesVariantUseCase } from "#src/modules/species/useCase/PurgeSpeciesVariantUseCase";
import { GetSpeciesUseCase } from "#src/modules/species/useCase/GetSpeciesUseCase";
import { ListCampaignSpeciesUseCase } from "#src/modules/species/useCase/ListCampaignSpeciesUseCase";
import { ListSpeciesCatalogUseCase } from "#src/modules/species/useCase/ListSpeciesCatalogUseCase";
import { SpeciesListing } from "#src/modules/species/useCase/SpeciesListing";
import { RestoreSpeciesUseCase } from "#src/modules/species/useCase/RestoreSpeciesUseCase";
import { RestoreSpeciesVariantUseCase } from "#src/modules/species/useCase/RestoreSpeciesVariantUseCase";
import { GetSpeciesCreationOptionsUseCase } from "#src/modules/species/useCase/GetSpeciesCreationOptionsUseCase";
import { GetSpeciesFeaturesUseCase } from "#src/modules/species/useCase/GetSpeciesFeaturesUseCase";
import { GetSpeciesUsagesUseCase } from "#src/modules/species/useCase/GetSpeciesUsagesUseCase";
import { ResolveSpeciesSelectionUseCase } from "#src/modules/species/useCase/ResolveSpeciesSelectionUseCase";
import { SpeciesReader } from "#src/modules/species/useCase/SpeciesReader";
import type { SpeciesReadMode } from "#src/modules/species/useCase/SpeciesReader";
import { GetSpeciesVariantUseCase } from "#src/modules/species/useCase/GetSpeciesVariantUseCase";
import { ListSpeciesVariantsUseCase } from "#src/modules/species/useCase/ListSpeciesVariantsUseCase";
import { UpdateSpeciesUseCase } from "#src/modules/species/useCase/UpdateSpeciesUseCase";
import { UpdateSpeciesVariantUseCase } from "#src/modules/species/useCase/UpdateSpeciesVariantUseCase";
import { ValidateSpeciesUseCase } from "#src/modules/species/useCase/ValidateSpeciesUseCase";
import { ValidateSpeciesVariantUseCase } from "#src/modules/species/useCase/ValidateSpeciesVariantUseCase";
import { purgeCampaignSpecies } from "#src/modules/species/purge/purgeCampaignSpecies";

import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { PublishSpeciesChangesHandler } from "#src/modules/species/events/PublishSpeciesChangesHandler";
import { ForkSpeciesController } from "#src/modules/species/http/controller/ForkSpeciesController";
import { ForkSpeciesUseCase } from "#src/modules/species/useCase/ForkSpeciesUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { species, speciesVariants } from "#src/modules/species/domain/entities/SpeciesTable";
import { NotFoundError } from "#core/error/http/index";
import { CreateSpeciesSchema, CreateSpeciesVariantSchema } from "#src/modules/species/domain/dto/CreateSpeciesDto";
import {
  SpeciesLifecycleCommandSchema,
  UpdateSpeciesSchema,
  UpdateSpeciesVariantSchema,
} from "#src/modules/species/domain/dto/UpdateSpeciesDto";

export const SPECIES_MODULE_DEPENDENCIES = "species.module.dependencies";

/**
 * Public port of the species module. Character modules read species through `service`
 * (`requireCatalogSpecies`, `isAvailableInCatalog`), their variants through `variants`
 * (`listAvailable`) and check and resolve a character's choice through `selection`
 * (`validateSpeciesSelection`, `resolveSpeciesSelection`, `getCreationOptions`). They store the
 * choice themselves, in their own transaction; inside it they pass its handle as `db` to every one
 * of these reads, because a read on the pool would need a second connection while the first is
 * held. Resolve with the full view (`isVisible` always true): the player view leaves hidden grants
 * out entirely and is only a preview. This module changes no actor.
 */
export type SpeciesModuleDependencies = {
  service: PublicService<SpeciesService>;
  variants: PublicService<SpeciesVariantsService>;
  selection: PublicService<SpeciesSelectionService>;
};

type RouteReadMode = Extract<SpeciesReadMode, "campaign" | "catalog">;

function perMode<T>(build: (mode: RouteReadMode) => T): Record<RouteReadMode, T> {
  return { campaign: build("campaign"), catalog: build("catalog") };
}

async function registerSpeciesModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("species", speciesPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const features = container.dependencies.require<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new SpeciesService(
    container.db,
    container.transactionManager,
    new SpeciesRepository(),
    assetsService,
    assetLinks.service,
    features.service,
    campaigns.access,
    rulesets.service,
  );
  const variants = new SpeciesVariantsService(service);
  const selection = new SpeciesSelectionService(container.db, features.service);

  history.register(service.trackedSpecies);
  history.register(service.trackedVariant);
  container.ports.eventBus.register(new PublishSpeciesChangesHandler(container.ports.realtime));
  // Custom features of a released species or variant become visible with it.
  assetsService.registerVisibilityProvider({
    name: "species-features",
    visibleIds: (input) => service.releasedContentIds(input),
  });
  // Custom species reach players through a release, not through content shares; variants with it.
  assetsService.registerContentType({
    assetType: "SPECIES",
    kind: "RULE",
    texts: SPECIES_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: SPECIES_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });
  assetsService.registerContentType({
    assetType: "SPECIES_VARIANT",
    kind: "RULE",
    texts: SPECIES_VARIANT_TEXTS,
    // Released with the species; a variant's own release off keeps it to the game master.
    releasedWith: (campaignId) => service.releasedVariantIds(campaignId),
    // A variant characters chose is deactivated, not taken from them.
    archivableWhileUsed: true,
    editRoutes: (input, db) => service.findVariantEditRoutes(input, db),
    revertibleActions: SPECIES_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });

  container.dependencies.set<SpeciesModuleDependencies>(SPECIES_MODULE_DEPENDENCIES, {
    service,
    variants,
    selection,
  });

  const listing = new SpeciesListing(service, assetsService);
  const reader = new SpeciesReader(service, variants, assetsService);
  const create = new CreateSpeciesUseCase(history, service.writer);
  const update = new UpdateSpeciesUseCase(history, service.writer);
  const archive = new DeleteSpeciesUseCase(history, service.writer);
  const restore = new RestoreSpeciesUseCase(history, service.writer);
  const createVariant = new CreateSpeciesVariantUseCase(history, service, variants);
  const updateVariant = new UpdateSpeciesVariantUseCase(history, service, variants);
  const archiveVariant = new DeleteSpeciesVariantUseCase(history, service, variants);
  const restoreVariant = new RestoreSpeciesVariantUseCase(history, service, variants);

  assetsService.global.register("SPECIES", {
    create: (context, command) => create.execute(context, { campaignId: null, command: CreateSpeciesSchema.parse(command) }),
    update: (context, speciesId, command) =>
      update.execute(context, { campaignId: null, speciesId, command: UpdateSpeciesSchema.parse(command) }),
    archive: (context, speciesId, command) =>
      archive.execute(context, { campaignId: null, speciesId, command: SpeciesLifecycleCommandSchema.parse(command) }),
    restore: (context, speciesId, command) =>
      restore.execute(context, { campaignId: null, speciesId, command: SpeciesLifecycleCommandSchema.parse(command) }),
  });
  assetsService.global.register("SPECIES_VARIANT", {
    create: (context, command, speciesId) => {
      if (!speciesId) throw new NotFoundError("Species not found");

      return createVariant.execute(context, {
        campaignId: null,
        speciesId,
        command: CreateSpeciesVariantSchema.parse(command),
      });
    },
    update: async (context, variantId, command) =>
      updateVariant.execute(context, {
        campaignId: null,
        speciesId: await variants.speciesIdOf(variantId),
        variantId,
        command: UpdateSpeciesVariantSchema.parse(command),
      }),
    archive: async (context, variantId, command) =>
      archiveVariant.execute(context, {
        campaignId: null,
        speciesId: await variants.speciesIdOf(variantId),
        variantId,
        command: SpeciesLifecycleCommandSchema.parse(command),
      }),
    restore: async (context, variantId, command) =>
      restoreVariant.execute(context, {
        campaignId: null,
        speciesId: await variants.speciesIdOf(variantId),
        variantId,
        command: SpeciesLifecycleCommandSchema.parse(command),
      }),
  });

  campaigns.purge.register({ module: "species", purge: purgeCampaignSpecies });

  app.register(async (speciesApp) => {
    registerSpeciesRoutes(speciesApp, {
      listCampaignSpeciesController: new ListCampaignSpeciesController(
        new ListCampaignSpeciesUseCase(listing),
      ),
      listSpeciesCatalogController: new ListSpeciesCatalogController(
        new ListSpeciesCatalogUseCase(listing),
      ),
      getSpeciesControllers: perMode(
        (mode) => new GetSpeciesController(new GetSpeciesUseCase(service, reader, mode)),
      ),
      listVariantsControllers: perMode(
        (mode) =>
          new ListSpeciesVariantsController(new ListSpeciesVariantsUseCase(reader, variants, mode)),
      ),
      getVariantControllers: perMode(
        (mode) =>
          new GetSpeciesVariantController(new GetSpeciesVariantUseCase(reader, variants, mode)),
      ),
      createSpeciesController: new CreateSpeciesController(create),
      updateSpeciesController: new UpdateSpeciesController(update),
      deleteSpeciesController: new DeleteSpeciesController(archive),
      restoreSpeciesController: new RestoreSpeciesController(restore),
      validateSpeciesController: new ValidateSpeciesController(new ValidateSpeciesUseCase(service)),
      createVariantController: new CreateSpeciesVariantController(createVariant),
      updateVariantController: new UpdateSpeciesVariantController(updateVariant),
      deleteVariantController: new DeleteSpeciesVariantController(archiveVariant),
      purgeVariantController: new PurgeSpeciesVariantController(
        new PurgeSpeciesVariantUseCase(history, service, variants),
      ),
      restoreVariantController: new RestoreSpeciesVariantController(restoreVariant),
      validateVariantController: new ValidateSpeciesVariantController(
        new ValidateSpeciesVariantUseCase(service, variants),
      ),
      getFeaturesController: new GetSpeciesFeaturesController(
        new GetSpeciesFeaturesUseCase(reader),
      ),
      getCreationOptionsController: new GetSpeciesCreationOptionsController(
        new GetSpeciesCreationOptionsUseCase(reader, selection),
      ),
      resolveSelectionController: new ResolveSpeciesSelectionController(
        new ResolveSpeciesSelectionUseCase(reader, selection),
      ),
      getCampaignUsagesController: new GetSpeciesUsagesController(
        new GetSpeciesUsagesUseCase(reader, service, true),
      ),
      getCatalogUsagesController: new GetSpeciesUsagesController(
        new GetSpeciesUsagesUseCase(reader, service, false),
      ),
      forkSpeciesController: new ForkSpeciesController(
        new ForkSpeciesUseCase(history, service.writer, service, variants, assetsService, media.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("species", "species", species, { content: true }));
  importExport.exports.registerFile(tableFile("species", "species-variants", speciesVariants, { content: true }));
  registerSpeciesImport(importExport, service, { create, update, createVariant, updateVariant });
}

export const speciesModule: AppModule = {
  name: "species",
  dependencies: [
    "system",
    "auth",
    "history",
    "ruleset",
    "campaigns",
    "import-export",
    "assets",
    "asset-links",
    "features",
    "media",
  ],
  register: registerSpeciesModule,
};
