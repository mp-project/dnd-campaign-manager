import { CLASS_TEXTS } from "#src/modules/classes/domain/texts";
import type { FastifyInstance } from "fastify";

import { registerClassImport } from "#src/modules/classes/imports/classImport";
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
import { CLASS_SECTIONS, type ClassSection } from "#src/modules/classes/domain/dto/ResponseClassDto";
import { ClassesRepository } from "#src/modules/classes/domain/repository/ClassesRepository";
import { CLASS_ASSET_ACTIONS } from "#src/modules/classes/history/TrackedClass";
import { CreateClassController } from "#src/modules/classes/http/controller/CreateClassController";
import { DeleteClassController } from "#src/modules/classes/http/controller/DeleteClassController";
import { GetClassController } from "#src/modules/classes/http/controller/GetClassController";
import { GetClassSectionController } from "#src/modules/classes/http/controller/GetClassSectionController";
import { GetClassUsagesController } from "#src/modules/classes/http/controller/GetClassUsagesController";
import { ListCampaignClassesController } from "#src/modules/classes/http/controller/ListCampaignClassesController";
import { ListClassCatalogController } from "#src/modules/classes/http/controller/ListClassCatalogController";
import { RestoreClassController } from "#src/modules/classes/http/controller/RestoreClassController";
import { UpdateClassController } from "#src/modules/classes/http/controller/UpdateClassController";
import { ValidateClassController } from "#src/modules/classes/http/controller/ValidateClassController";
import { registerClassesRoutes } from "#src/modules/classes/http/routes/v1/ClassesRoutes";
import { classesPermissionDefinitions } from "#src/modules/classes/permissions/ClassesPermissions";
import { ClassesService } from "#src/modules/classes/service/ClassesService";
import { ClassSelectionService } from "#src/modules/classes/service/ClassSelectionService";
import { ClassReader } from "#src/modules/classes/useCase/ClassReader";
import { CreateClassUseCase } from "#src/modules/classes/useCase/CreateClassUseCase";
import { DeleteClassUseCase } from "#src/modules/classes/useCase/DeleteClassUseCase";
import { GetClassSectionUseCase } from "#src/modules/classes/useCase/GetClassSectionUseCase";
import { GetClassUsagesUseCase } from "#src/modules/classes/useCase/GetClassUsagesUseCase";
import { GetClassUseCase } from "#src/modules/classes/useCase/GetClassUseCase";
import { ClassListing } from "#src/modules/classes/useCase/ClassListing";
import { ListCampaignClassesUseCase } from "#src/modules/classes/useCase/ListCampaignClassesUseCase";
import { ListClassCatalogUseCase } from "#src/modules/classes/useCase/ListClassCatalogUseCase";
import { RestoreClassUseCase } from "#src/modules/classes/useCase/RestoreClassUseCase";
import { UpdateClassUseCase } from "#src/modules/classes/useCase/UpdateClassUseCase";
import { ValidateClassUseCase } from "#src/modules/classes/useCase/ValidateClassUseCase";
import {
  FEATURES_MODULE_DEPENDENCIES,
  type FeaturesModuleDependencies,
} from "#src/modules/features/index";
import { ForkClassController } from "#src/modules/classes/http/controller/ForkClassController";
import { ForkClassUseCase } from "#src/modules/classes/useCase/ForkClassUseCase";
import { PublishClassChangesHandler } from "#src/modules/classes/events/PublishClassChangesHandler";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { purgeCampaignClasses } from "#src/modules/classes/purge/purgeCampaignClasses";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { classes } from "#src/modules/classes/domain/entities/ClassesTable";
import { CreateClassSchema } from "#src/modules/classes/domain/dto/CreateClassDto";
import { ClassLifecycleCommandSchema, UpdateClassSchema } from "#src/modules/classes/domain/dto/UpdateClassDto";

export const CLASSES_MODULE_DEPENDENCIES = "classes.module.dependencies";

/**
 * Public port of the classes module. Actor progression reads classes through `service`
 * (`requireCatalogClass`, `requireSelectableClass`) and the read models in `ClassViews`
 * (`getProgression`, `getFeatureGrants`, `getMulticlassRequirements` …); it stores levels and
 * decisions itself.
 */
export type ClassesModuleDependencies = {
  service: PublicService<ClassesService>;
  /** A character's class at its level (`resolveAssignment`), for the character modules. */
  selection: PublicService<ClassSelectionService>;
};

async function registerClassesModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions("classes", classesPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const features = container.dependencies.require<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new ClassesService(
    container.db,
    container.transactionManager,
    new ClassesRepository(),
    assetsService,
    assetLinks.service,
    features.service,
    campaigns.access,
  );

  history.register(service.trackedClass);
  // Custom features of a released class become visible with it.
  assetsService.registerVisibilityProvider({
    name: "class-features",
    visibleIds: (input) => service.releasedContentIds(input),
  });
  // Custom classes reach players through a release, not through content shares.
  assetsService.registerContentType({
    assetType: "CLASS",
    kind: "RULE",
    texts: CLASS_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: CLASS_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });

  container.dependencies.set<ClassesModuleDependencies>(CLASSES_MODULE_DEPENDENCIES, {
    service,
    selection: new ClassSelectionService(service, features.service, assetsService),
  });

  const listing = new ClassListing(service, assetsService);
  const reader = new ClassReader(service, assetsService);
  const catalogSectionControllers = Object.fromEntries(
    CLASS_SECTIONS.map((section) => [
      section,
      new GetClassSectionController(new GetClassSectionUseCase(reader, section)),
    ]),
  ) as Record<ClassSection, GetClassSectionController>;

  const create = new CreateClassUseCase(history, service.writer);
  const update = new UpdateClassUseCase(history, service.writer);
  const archive = new DeleteClassUseCase(history, service.writer);
  const restore = new RestoreClassUseCase(history, service.writer);

  assetsService.global.register("CLASS", {
    create: (context, command) => create.execute(context, { campaignId: null, command: CreateClassSchema.parse(command) }),
    update: (context, classId, command) =>
      update.execute(context, { campaignId: null, classId, command: UpdateClassSchema.parse(command) }),
    archive: (context, classId, command) =>
      archive.execute(context, { campaignId: null, classId, command: ClassLifecycleCommandSchema.parse(command) }),
    restore: (context, classId, command) =>
      restore.execute(context, { campaignId: null, classId, command: ClassLifecycleCommandSchema.parse(command) }),
  });

  campaigns.purge.register({ module: "classes", purge: purgeCampaignClasses });
  container.ports.eventBus.register(new PublishClassChangesHandler(container.ports.realtime));

  app.register(async (classesApp) => {
    registerClassesRoutes(classesApp, {
      listCampaignClassesController: new ListCampaignClassesController(
        new ListCampaignClassesUseCase(listing),
      ),
      listClassCatalogController: new ListClassCatalogController(
        new ListClassCatalogUseCase(listing),
      ),
      getCampaignClassController: new GetClassController(
        new GetClassUseCase(service, reader, "campaign"),
      ),
      getCatalogClassController: new GetClassController(
        new GetClassUseCase(service, reader, "catalog"),
      ),
      catalogSectionControllers,
      createClassController: new CreateClassController(create),
      updateClassController: new UpdateClassController(update),
      deleteClassController: new DeleteClassController(archive),
      restoreClassController: new RestoreClassController(restore),
      validateClassController: new ValidateClassController(new ValidateClassUseCase(service)),
      getCampaignClassUsagesController: new GetClassUsagesController(
        new GetClassUsagesUseCase(service, assetsService, true),
      ),
      getCatalogClassUsagesController: new GetClassUsagesController(
        new GetClassUsagesUseCase(service, assetsService, false),
      ),
      forkClassController: new ForkClassController(
        new ForkClassUseCase(history, service.writer, service, assetsService, media.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("classes", "classes", classes, { content: true }));
  registerClassImport(importExport, service, { create, update });
}

export const classesModule: AppModule = {
  name: "classes",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "features", "media"],
  register: registerClassesModule,
};
