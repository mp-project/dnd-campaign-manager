import type { PublicService } from "#core/app/publicService";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import {
  CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES,
  type CampaignSettingsModuleDependencies,
} from "#src/modules/campaign-settings/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { LOCATIONS_MODULE_DEPENDENCIES, type LocationsModuleDependencies } from "#src/modules/locations/index";
import { ReputationRepository } from "#src/modules/reputation/domain/repository/ReputationRepository";
import { PublishReputationChangesHandler } from "#src/modules/reputation/events/PublishReputationChangesHandler";
import { AdjustReputationController } from "#src/modules/reputation/http/controller/AdjustReputationController";
import { CreateReputationAccountController } from "#src/modules/reputation/http/controller/CreateReputationAccountController";
import { GetReputationAccountController } from "#src/modules/reputation/http/controller/GetReputationAccountController";
import { ListRecentReputationEntriesController } from "#src/modules/reputation/http/controller/ListRecentReputationEntriesController";
import { ListReputationAccountsController } from "#src/modules/reputation/http/controller/ListReputationAccountsController";
import { ReverseReputationEntryController } from "#src/modules/reputation/http/controller/ReverseReputationEntryController";
import { registerReputationRoutes } from "#src/modules/reputation/http/routes/v1/ReputationRoutes";
import { reputationPermissionDefinitions } from "#src/modules/reputation/permissions/ReputationPermissions";
import { purgeCampaignReputation } from "#src/modules/reputation/purge/purgeCampaignReputation";
import { ReputationService } from "#src/modules/reputation/service/ReputationService";
import { AdjustReputationUseCase } from "#src/modules/reputation/useCase/AdjustReputationUseCase";
import { CreateReputationAccountUseCase } from "#src/modules/reputation/useCase/CreateReputationAccountUseCase";
import { GetReputationAccountUseCase } from "#src/modules/reputation/useCase/GetReputationAccountUseCase";
import { ListRecentReputationEntriesUseCase } from "#src/modules/reputation/useCase/ListRecentReputationEntriesUseCase";
import { ListReputationAccountsUseCase } from "#src/modules/reputation/useCase/ListReputationAccountsUseCase";
import { FACTIONS_MODULE_DEPENDENCIES, type FactionsModuleDependencies } from "#src/modules/factions/index";
import {
  NOTIFICATIONS_MODULE_DEPENDENCIES,
  type NotificationsModuleDependencies,
} from "#src/modules/notifications/index";
import { NotifyTierChangeHandler } from "#src/modules/reputation/events/NotifyTierChangeHandler";
import { ReverseReputationEntryUseCase } from "#src/modules/reputation/useCase/ReverseReputationEntryUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { reputationAccounts, reputationEntries } from "#src/modules/reputation/domain/entities/ReputationTable";
import { registerReputationParts } from "#src/modules/reputation/imports/reputationParts";
import { TakeOverReputationUseCase } from "#src/modules/reputation/useCase/TakeOverReputationUseCase";

async function registerReputationModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("reputation", reputationPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const locations = container.dependencies.require<LocationsModuleDependencies>(LOCATIONS_MODULE_DEPENDENCIES);
  const factions = container.dependencies.require<FactionsModuleDependencies>(FACTIONS_MODULE_DEPENDENCIES);
  const settings = container.dependencies.require<CampaignSettingsModuleDependencies>(
    CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES,
  );
  const notifications = container.dependencies.require<NotificationsModuleDependencies>(
    NOTIFICATIONS_MODULE_DEPENDENCIES,
  );
  const history = container.requirePort("history");
  const service = new ReputationService(
    container.db,
    new ReputationRepository(),
    assets.service,
    locations.service,
    factions.service,
    settings.service,
    campaigns.access,
  );

  container.dependencies.set<ReputationModuleDependencies>(REPUTATION_MODULE_DEPENDENCIES, { service });
  history.register(service.trackedAccount);
  history.register(service.trackedEntry);
  container.ports.eventBus.register(new PublishReputationChangesHandler(container.ports.realtime));
  container.ports.eventBus.register(
    new NotifyTierChangeHandler(service, campaigns.service, assets.service, notifications.service),
  );
  campaigns.purge.register({ module: "reputation", purge: purgeCampaignReputation });

  app.register(async (reputationApp) => {
    registerReputationRoutes(reputationApp, {
      listReputationAccountsController: new ListReputationAccountsController(new ListReputationAccountsUseCase(service)),
      createReputationAccountController: new CreateReputationAccountController(
        new CreateReputationAccountUseCase(history, service),
      ),
      getReputationAccountController: new GetReputationAccountController(new GetReputationAccountUseCase(service)),
      adjustReputationController: new AdjustReputationController(new AdjustReputationUseCase(history, service)),
      reverseReputationEntryController: new ReverseReputationEntryController(
        new ReverseReputationEntryUseCase(history, service),
      ),
      listRecentReputationEntriesController: new ListRecentReputationEntriesController(
        new ListRecentReputationEntriesUseCase(service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("reputation", "reputation-accounts", reputationAccounts));
  importExport.exports.registerFile(tableFile("reputation", "reputation-entries", reputationEntries));
  registerReputationParts(importExport, new TakeOverReputationUseCase(history, service));
}

export const REPUTATION_MODULE_DEPENDENCIES = "reputation.module.dependencies";

/** For content that books the group's reputation (quests reaching an outcome). */
export type ReputationModuleDependencies = {
  service: PublicService<ReputationService>;
};

export const reputationModule: AppModule = {
  name: "reputation",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "campaign-settings", "assets", "locations", "factions", "notifications"],
  register: registerReputationModule,
};
