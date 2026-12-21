import type { FastifyInstance } from "fastify";

import { registerFlagPart } from "#src/modules/campaign-state/imports/flagPart";
import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { CampaignFlagsRepository } from "#src/modules/campaign-state/domain/repository/CampaignFlagsRepository";
import { PublishCampaignStateChangesHandler } from "#src/modules/campaign-state/events/PublishCampaignStateChangesHandler";
import { CreateCampaignFlagController } from "#src/modules/campaign-state/http/controller/CreateCampaignFlagController";
import { DeleteCampaignFlagController } from "#src/modules/campaign-state/http/controller/DeleteCampaignFlagController";
import { ListCampaignFlagsController } from "#src/modules/campaign-state/http/controller/ListCampaignFlagsController";
import { UpdateCampaignFlagController } from "#src/modules/campaign-state/http/controller/UpdateCampaignFlagController";
import { registerCampaignFlagsRoutes } from "#src/modules/campaign-state/http/routes/v1/CampaignFlagsRoutes";
import { campaignStatePermissionDefinitions } from "#src/modules/campaign-state/permissions/CampaignStatePermissions";
import { purgeCampaignState } from "#src/modules/campaign-state/purge/purgeCampaignState";
import { CampaignStateService } from "#src/modules/campaign-state/service/CampaignStateService";
import { CreateCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/CreateCampaignFlagUseCase";
import { DeleteCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/DeleteCampaignFlagUseCase";
import { ListCampaignFlagsUseCase } from "#src/modules/campaign-state/useCase/ListCampaignFlagsUseCase";
import { UpdateCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/UpdateCampaignFlagUseCase";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { campaignFlags } from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";

export const CAMPAIGN_STATE_MODULE_DEPENDENCIES = "campaign-state.module.dependencies";

/** For content naming story flags (storylines): which flags exist, and what keeps one from being deleted. */
export type CampaignStateModuleDependencies = {
  service: PublicService<CampaignStateService>;
  useCases: { listFlags: ListCampaignFlagsUseCase };
};

async function registerCampaignStateModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("campaign-state", campaignStatePermissionDefinitions);

  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const service = new CampaignStateService(container.db, new CampaignFlagsRepository(), campaigns);

  history.register(service.trackedFlag);
  container.ports.eventBus.register(new PublishCampaignStateChangesHandler(container.ports.realtime));
  campaigns.purge.register({ module: "campaign-state", purge: purgeCampaignState });
  const listFlags = new ListCampaignFlagsUseCase(service);
  container.dependencies.set<CampaignStateModuleDependencies>(CAMPAIGN_STATE_MODULE_DEPENDENCIES, { service, useCases: { listFlags } });

  app.register(async (stateApp) => {
    registerCampaignFlagsRoutes(stateApp, {
      listCampaignFlagsController: new ListCampaignFlagsController(listFlags),
      createCampaignFlagController: new CreateCampaignFlagController(new CreateCampaignFlagUseCase(history, service)),
      updateCampaignFlagController: new UpdateCampaignFlagController(new UpdateCampaignFlagUseCase(history, service)),
      deleteCampaignFlagController: new DeleteCampaignFlagController(new DeleteCampaignFlagUseCase(history, service)),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("campaign-state", "flags", campaignFlags));
  registerFlagPart(importExport, new CreateCampaignFlagUseCase(history, service));
}

/**
 * The state of a campaign's game that isn't content. For now its story flags; later the table's
 * state (where characters are, places visited, persons met).
 */
export const campaignStateModule: AppModule = {
  name: "campaign-state",
  dependencies: ["system", "auth", "history", "campaigns", "import-export"],
  register: registerCampaignStateModule,
};
