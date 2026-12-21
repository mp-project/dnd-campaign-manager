import { SUBCLASS_TEXTS } from "#src/modules/subclasses/domain/texts";
import type { FastifyInstance } from "fastify";

import { registerSubclassImport } from "#src/modules/subclasses/imports/subclassImport";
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
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { PublishSubclassChangesHandler } from "#src/modules/subclasses/events/PublishSubclassChangesHandler";
import {
  CLASSES_MODULE_DEPENDENCIES,
  type ClassesModuleDependencies,
} from "#src/modules/classes/index";
import {
  FEATURES_MODULE_DEPENDENCIES,
  type FeaturesModuleDependencies,
} from "#src/modules/features/index";
import {
  SUBCLASS_SECTIONS,
  type SubclassSection,
} from "#src/modules/subclasses/domain/dto/ResponseSubclassDto";
import { SubclassesRepository } from "#src/modules/subclasses/domain/repository/SubclassesRepository";
import { SUBCLASS_ASSET_ACTIONS } from "#src/modules/subclasses/history/TrackedSubclass";
import { CheckSubclassSelectionController } from "#src/modules/subclasses/http/controller/CheckSubclassSelectionController";
import { CreateSubclassController } from "#src/modules/subclasses/http/controller/CreateSubclassController";
import { DeleteSubclassController } from "#src/modules/subclasses/http/controller/DeleteSubclassController";
import { PurgeSubclassController } from "#src/modules/subclasses/http/controller/PurgeSubclassController";
import { GetSubclassController } from "#src/modules/subclasses/http/controller/GetSubclassController";
import { GetSubclassSectionController } from "#src/modules/subclasses/http/controller/GetSubclassSectionController";
import { GetSubclassUsagesController } from "#src/modules/subclasses/http/controller/GetSubclassUsagesController";
import { ListCatalogSubclassesController } from "#src/modules/subclasses/http/controller/ListCatalogSubclassesController";
import { ListCampaignSubclassesController } from "#src/modules/subclasses/http/controller/ListCampaignSubclassesController";
import { ListClassSubclassesController } from "#src/modules/subclasses/http/controller/ListClassSubclassesController";
import { RestoreSubclassController } from "#src/modules/subclasses/http/controller/RestoreSubclassController";
import { UpdateSubclassController } from "#src/modules/subclasses/http/controller/UpdateSubclassController";
import { ValidateSubclassController } from "#src/modules/subclasses/http/controller/ValidateSubclassController";
import { registerSubclassesRoutes } from "#src/modules/subclasses/http/routes/v1/SubclassesRoutes";
import { subclassesPermissionDefinitions } from "#src/modules/subclasses/permissions/SubclassesPermissions";
import { SubclassesService } from "#src/modules/subclasses/service/SubclassesService";
import { CheckSubclassSelectionUseCase } from "#src/modules/subclasses/useCase/CheckSubclassSelectionUseCase";
import { CreateSubclassUseCase } from "#src/modules/subclasses/useCase/CreateSubclassUseCase";
import { DeleteSubclassUseCase } from "#src/modules/subclasses/useCase/DeleteSubclassUseCase";
import { PurgeSubclassUseCase } from "#src/modules/subclasses/useCase/PurgeSubclassUseCase";
import { GetSubclassSectionUseCase } from "#src/modules/subclasses/useCase/GetSubclassSectionUseCase";
import { GetSubclassUsagesUseCase } from "#src/modules/subclasses/useCase/GetSubclassUsagesUseCase";
import { GetSubclassUseCase } from "#src/modules/subclasses/useCase/GetSubclassUseCase";
import { ListCatalogSubclassesUseCase } from "#src/modules/subclasses/useCase/ListCatalogSubclassesUseCase";
import { ListCampaignSubclassesUseCase } from "#src/modules/subclasses/useCase/ListCampaignSubclassesUseCase";
import { ListClassSubclassesUseCase } from "#src/modules/subclasses/useCase/ListClassSubclassesUseCase";
import { SubclassListing } from "#src/modules/subclasses/useCase/SubclassListing";
import { RestoreSubclassUseCase } from "#src/modules/subclasses/useCase/RestoreSubclassUseCase";
import { SubclassReader } from "#src/modules/subclasses/useCase/SubclassReader";
import { UpdateSubclassUseCase } from "#src/modules/subclasses/useCase/UpdateSubclassUseCase";
import { ValidateSubclassUseCase } from "#src/modules/subclasses/useCase/ValidateSubclassUseCase";
import { purgeCampaignSubclasses } from "#src/modules/subclasses/purge/purgeCampaignSubclasses";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { subclasses } from "#src/modules/subclasses/domain/entities/SubclassesTable";
import { CreateSubclassSchema } from "#src/modules/subclasses/domain/dto/CreateSubclassDto";
import { SubclassLifecycleCommandSchema, UpdateSubclassSchema } from "#src/modules/subclasses/domain/dto/UpdateSubclassDto";

export const SUBCLASSES_MODULE_DEPENDENCIES = "subclasses.module.dependencies";

/**
 * Public port of the subclasses module. Actor progression checks and reads a subclass for a class
 * assignment through `service` (`validateSelection`, `requireSelectableSubclass`,
 * `listReadableForClass`, `definitionFor`) and the read models in `SubclassViews`; it stores the
 * chosen subclass on the assignment itself, one per assignment.
 */
export type SubclassesModuleDependencies = {
  service: PublicService<SubclassesService>;
};

async function registerSubclassesModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "subclasses",
    subclassesPermissionDefinitions,
  );

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const features = container.dependencies.require<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES);
  const classes = container.dependencies.require<ClassesModuleDependencies>(CLASSES_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new SubclassesService(
    container.db,
    container.transactionManager,
    new SubclassesRepository(),
    assetsService,
    assetLinks.service,
    features.service,
    classes.service,
    campaigns.access,
  );

  history.register(service.trackedSubclass);
  // Custom features and spells of a released subclass become visible with it.
  assetsService.registerVisibilityProvider({
    name: "subclass-content",
    visibleIds: (input) => service.releasedContentIds(input),
  });
  // Custom subclasses reach players through a release, not through content shares.
  assetsService.registerContentType({
    assetType: "SUBCLASS",
    kind: "RULE",
    texts: SUBCLASS_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: SUBCLASS_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    verifyDependents: (sources, db, context) => service.verifyDependents(sources, db, context),
  });

  // A copy of a class takes the subclasses the campaign may use, with their pictures.
  // A released subclass's own spell list reaches players with its spells, like a class's.
  classes.service.registerSpellListSource((campaignId) => service.repository.releasedSpellListIdsQuery(campaignId));
  classes.service.registerForkStep(async (scope, { access, actorId, campaignId, source, copy }) => {
    const copied = await service.forkForClass(scope, {
      access,
      actorId,
      campaignId,
      sourceClassId: source.characterClass.id,
      copyClassId: copy.characterClass.id,
    });

    for (const pair of copied) {
      await assets.service.copyLicenseAndTranslations(scope, { campaignId, ...pair });
      await media.service.copyAssignments(scope, { campaignId, ...pair });
    }
  });
  container.ports.eventBus.register(new PublishSubclassChangesHandler(container.ports.realtime));

  container.dependencies.set<SubclassesModuleDependencies>(SUBCLASSES_MODULE_DEPENDENCIES, {
    service,
  });

  const listing = new SubclassListing(service, classes.service, assetsService);
  const reader = new SubclassReader(service, assetsService);
  const catalogSectionControllers = Object.fromEntries(
    SUBCLASS_SECTIONS.map((section) => [
      section,
      new GetSubclassSectionController(new GetSubclassSectionUseCase(reader, section)),
    ]),
  ) as Record<SubclassSection, GetSubclassSectionController>;

  const create = new CreateSubclassUseCase(history, service.writer);
  const update = new UpdateSubclassUseCase(history, service.writer);
  const archive = new DeleteSubclassUseCase(history, service.writer);
  const restore = new RestoreSubclassUseCase(history, service.writer);

  assetsService.global.register("SUBCLASS", {
    create: (context, command) => create.execute(context, { campaignId: null, command: CreateSubclassSchema.parse(command) }),
    update: (context, subclassId, command) =>
      update.execute(context, { campaignId: null, subclassId, command: UpdateSubclassSchema.parse(command) }),
    archive: (context, subclassId, command) =>
      archive.execute(context, { campaignId: null, subclassId, command: SubclassLifecycleCommandSchema.parse(command) }),
    restore: (context, subclassId, command) =>
      restore.execute(context, { campaignId: null, subclassId, command: SubclassLifecycleCommandSchema.parse(command) }),
  });

  campaigns.purge.register({ module: "subclasses", purge: purgeCampaignSubclasses });

  app.register(async (subclassesApp) => {
    registerSubclassesRoutes(subclassesApp, {
      listCatalogSubclassesController: new ListCatalogSubclassesController(new ListCatalogSubclassesUseCase(listing)),
      listCampaignSubclassesController: new ListCampaignSubclassesController(
        new ListCampaignSubclassesUseCase(listing),
      ),
      listClassSubclassesController: new ListClassSubclassesController(
        new ListClassSubclassesUseCase(listing),
      ),
      getCampaignSubclassController: new GetSubclassController(
        new GetSubclassUseCase(service, reader, "campaign"),
      ),
      getCatalogSubclassController: new GetSubclassController(
        new GetSubclassUseCase(service, reader, "catalog"),
      ),
      catalogSectionControllers,
      checkSubclassSelectionController: new CheckSubclassSelectionController(
        new CheckSubclassSelectionUseCase(service, assetsService),
      ),
      createSubclassController: new CreateSubclassController(create),
      updateSubclassController: new UpdateSubclassController(update),
      deleteSubclassController: new DeleteSubclassController(archive),
      restoreSubclassController: new RestoreSubclassController(restore),
      purgeSubclassController: new PurgeSubclassController(new PurgeSubclassUseCase(history, service)),
      validateSubclassController: new ValidateSubclassController(
        new ValidateSubclassUseCase(service),
      ),
      getCampaignSubclassUsagesController: new GetSubclassUsagesController(
        new GetSubclassUsagesUseCase(service, assetsService, true),
      ),
      getCatalogSubclassUsagesController: new GetSubclassUsagesController(
        new GetSubclassUsagesUseCase(service, assetsService, false),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("subclasses", "subclasses", subclasses, { content: true }));
  registerSubclassImport(importExport, service, { create, update });
}

export const subclassesModule: AppModule = {
  name: "subclasses",
  dependencies: [
    "system",
    "auth",
    "history",
    "campaigns",
    "import-export",
    "assets",
    "asset-links",
    "features",
    "classes",
    "media",
  ],
  register: registerSubclassesModule,
};
