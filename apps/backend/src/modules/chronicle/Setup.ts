import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { RecordChronicleEntryHandler } from "#src/modules/chronicle/events/RecordChronicleEntryHandler";
import { ChronicleEntriesRepository } from "#src/modules/chronicle/domain/repository/ChronicleEntriesRepository";
import { CreateChronicleEntryController } from "#src/modules/chronicle/http/controller/CreateChronicleEntryController";
import { DeleteChronicleEntryController } from "#src/modules/chronicle/http/controller/DeleteChronicleEntryController";
import { ListChronicleController } from "#src/modules/chronicle/http/controller/ListChronicleController";
import { UpdateChronicleEntryController } from "#src/modules/chronicle/http/controller/UpdateChronicleEntryController";
import { registerChronicleRoutes } from "#src/modules/chronicle/http/routes/v1/ChronicleRoutes";
import { chroniclePermissionDefinitions } from "#src/modules/chronicle/permissions/ChroniclePermissions";
import { purgeCampaignChronicle } from "#src/modules/chronicle/purge/purgeCampaignChronicle";
import { ChronicleService } from "#src/modules/chronicle/service/ChronicleService";
import { CreateChronicleEntryUseCase } from "#src/modules/chronicle/useCase/CreateChronicleEntryUseCase";
import { DeleteChronicleEntryUseCase } from "#src/modules/chronicle/useCase/DeleteChronicleEntryUseCase";
import { ListChronicleUseCase } from "#src/modules/chronicle/useCase/ListChronicleUseCase";
import { UpdateChronicleEntryUseCase } from "#src/modules/chronicle/useCase/UpdateChronicleEntryUseCase";
import { SESSIONS_MODULE_DEPENDENCIES, type SessionsModuleDependencies } from "#src/modules/sessions/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { chronicleEntries } from "#src/modules/chronicle/domain/entities/ChronicleEntriesTable";
import { registerChroniclePart } from "#src/modules/chronicle/imports/chroniclePart";

export const CHRONICLE_MODULE_DEPENDENCIES = "chronicle.module.dependencies";

/** For the handlers recording what happened (`ChronicleService.record`). */
export type ChronicleModuleDependencies = {
  service: PublicService<ChronicleService>;
};

async function registerChronicleModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("chronicle", chroniclePermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const sessions = container.dependencies.require<SessionsModuleDependencies>(SESSIONS_MODULE_DEPENDENCIES);
  const service = new ChronicleService(
    container.db,
    container.transactionManager,
    new ChronicleEntriesRepository(),
    assets.service,
    sessions.service,
    campaigns.access,
  );
  const realtime = container.ports.realtime;

  campaigns.purge.register({ module: "chronicle", purge: purgeCampaignChronicle });
  container.ports.eventBus.register(new RecordChronicleEntryHandler(service, realtime));
  container.dependencies.set<ChronicleModuleDependencies>(CHRONICLE_MODULE_DEPENDENCIES, { service });

  app.register(async (chronicleApp) => {
    registerChronicleRoutes(chronicleApp, {
      listChronicleController: new ListChronicleController(new ListChronicleUseCase(service, assets.service)),
      createChronicleEntryController: new CreateChronicleEntryController(
        new CreateChronicleEntryUseCase(service, assets.service, realtime),
      ),
      updateChronicleEntryController: new UpdateChronicleEntryController(
        new UpdateChronicleEntryUseCase(service, assets.service, realtime),
      ),
      deleteChronicleEntryController: new DeleteChronicleEntryController(
        new DeleteChronicleEntryUseCase(service, assets.service, realtime),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(
    tableFile("chronicle", "chronicle-entries", chronicleEntries, { map: (row) => ({ ...row, visibleTo: null }) }),
  );
  registerChroniclePart(importExport, service.repository);
}

/**
 * What happened in a campaign: entries game master and editors write, and those recorded from what
 * the other modules report, each belonging to the session it happened in.
 */
export const chronicleModule: AppModule = {
  name: "chronicle",
  dependencies: ["system", "auth", "campaigns", "import-export", "assets", "sessions"],
  register: registerChronicleModule,
};
