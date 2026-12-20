import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { GetContentAppearancesController } from "#src/modules/content-frame/http/controller/GetContentAppearancesController";
import { GetContentFrameController } from "#src/modules/content-frame/http/controller/GetContentFrameController";
import { registerContentFrameRoutes } from "#src/modules/content-frame/http/routes/v1/ContentFrameRoutes";
import { contentFramePermissionDefinitions } from "#src/modules/content-frame/permissions/ContentFramePermissions";
import { GetContentAppearancesUseCase } from "#src/modules/content-frame/useCase/GetContentAppearancesUseCase";
import { GetContentFrameUseCase } from "#src/modules/content-frame/useCase/GetContentFrameUseCase";
import { ENCOUNTERS_MODULE_DEPENDENCIES, type EncountersModuleDependencies } from "#src/modules/encounters/index";
import { FACTIONS_MODULE_DEPENDENCIES, type FactionsModuleDependencies } from "#src/modules/factions/index";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { QUESTS_MODULE_DEPENDENCIES, type QuestsModuleDependencies } from "#src/modules/quests/index";
import { STORYLINES_MODULE_DEPENDENCIES, type StorylinesModuleDependencies } from "#src/modules/storylines/index";

async function registerContentFrameModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("content-frame", contentFramePermissionDefinitions);

  const require = <T>(token: string) => container.dependencies.require<T>(token);
  const assets = require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES).service;
  const media = require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES).service;
  const { origins } = require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  const lists = {
    ...require<FactionsModuleDependencies>(FACTIONS_MODULE_DEPENDENCIES).useCases,
    ...require<QuestsModuleDependencies>(QUESTS_MODULE_DEPENDENCIES).useCases,
    ...require<EncountersModuleDependencies>(ENCOUNTERS_MODULE_DEPENDENCIES).useCases,
    ...require<StorylinesModuleDependencies>(STORYLINES_MODULE_DEPENDENCIES).useCases,
  };

  app.register(async (frameApp) => {
    registerContentFrameRoutes(frameApp, {
      getContentFrameController: new GetContentFrameController(new GetContentFrameUseCase(assets, media, origins)),
      getContentAppearancesController: new GetContentAppearancesController(new GetContentAppearancesUseCase(assets, lists)),
    });
  });
}

/** Bundles what a window around content needs from several modules; keeps nothing of its own. */
export const contentFrameModule: AppModule = {
  name: "content-frame",
  dependencies: ["system", "auth", "import-export", "assets", "media", "factions", "quests", "encounters", "storylines"],
  register: registerContentFrameModule,
};
