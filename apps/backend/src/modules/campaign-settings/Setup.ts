import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { CampaignSettingsRepository } from "#src/modules/campaign-settings/domain/repository/CampaignSettingsRepository";
import { PublishSettingsChangesHandler } from "#src/modules/campaign-settings/events/PublishSettingsChangesHandler";
import { GetCampaignSettingsController } from "#src/modules/campaign-settings/http/controller/GetCampaignSettingsController";
import { UpdatePlayerRightsController } from "#src/modules/campaign-settings/http/controller/UpdatePlayerRightsController";
import { UpdatePartyController } from "#src/modules/campaign-settings/http/controller/UpdatePartyController";
import { UpdateProgressionController } from "#src/modules/campaign-settings/http/controller/UpdateProgressionController";
import { UpdateReputationSettingsController } from "#src/modules/campaign-settings/http/controller/UpdateReputationSettingsController";
import { UpdateUnitsController } from "#src/modules/campaign-settings/http/controller/UpdateUnitsController";
import { UpdateTableRulesController } from "#src/modules/campaign-settings/http/controller/UpdateTableRulesController";
import { registerCampaignSettingsRoutes } from "#src/modules/campaign-settings/http/routes/v1/CampaignSettingsRoutes";
import { campaignSettingsPermissionDefinitions } from "#src/modules/campaign-settings/permissions/CampaignSettingsPermissions";
import { CampaignSettingsService } from "#src/modules/campaign-settings/service/CampaignSettingsService";
import { GetCampaignSettingsUseCase } from "#src/modules/campaign-settings/useCase/GetCampaignSettingsUseCase";
import { UpdatePlayerRightsUseCase } from "#src/modules/campaign-settings/useCase/UpdatePlayerRightsUseCase";
import { UpdatePartyUseCase } from "#src/modules/campaign-settings/useCase/UpdatePartyUseCase";
import { UpdateProgressionUseCase } from "#src/modules/campaign-settings/useCase/UpdateProgressionUseCase";
import { UpdateReputationSettingsUseCase } from "#src/modules/campaign-settings/useCase/UpdateReputationSettingsUseCase";
import { UpdateUnitsUseCase } from "#src/modules/campaign-settings/useCase/UpdateUnitsUseCase";
import { UpdateTableRulesUseCase } from "#src/modules/campaign-settings/useCase/UpdateTableRulesUseCase";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { campaignSettings } from "#src/modules/campaign-settings/domain/entities/CampaignSettingsTable";

export const CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES = "campaign-settings.module.dependencies";

/** For modules whose behaviour follows a setting (sections come with them). */
export type CampaignSettingsModuleDependencies = {
  service: PublicService<CampaignSettingsService>;
};

async function registerCampaignSettingsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "campaign-settings",
    campaignSettingsPermissionDefinitions,
  );

  const history = container.requirePort("history");

  const service = new CampaignSettingsService(
    container.db,
    new CampaignSettingsRepository(),
    container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES),
  );

  history.register(service.trackedSettings);
  container.ports.eventBus.register(new PublishSettingsChangesHandler(container.ports.realtime));
  container.dependencies.set<CampaignSettingsModuleDependencies>(CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES, { service });

  app.register(async (settingsApp) => {
    registerCampaignSettingsRoutes(settingsApp, {
      getCampaignSettingsController: new GetCampaignSettingsController(new GetCampaignSettingsUseCase(service)),
      updateTableRulesController: new UpdateTableRulesController(new UpdateTableRulesUseCase(history, service)),
      updatePlayerRightsController: new UpdatePlayerRightsController(new UpdatePlayerRightsUseCase(history, service)),
      updateUnitsController: new UpdateUnitsController(new UpdateUnitsUseCase(history, service)),
      updateReputationSettingsController: new UpdateReputationSettingsController(
        new UpdateReputationSettingsUseCase(history, service),
      ),
      updatePartyController: new UpdatePartyController(new UpdatePartyUseCase(history, service)),
      updateProgressionController: new UpdateProgressionController(new UpdateProgressionUseCase(history, service)),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("campaign-settings", "settings", campaignSettings));
}

export const campaignSettingsModule: AppModule = {
  name: "campaign-settings",
  dependencies: ["system", "auth", "history", "campaigns", "import-export"],
  register: registerCampaignSettingsModule,
};
