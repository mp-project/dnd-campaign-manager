import { CopyFromLibraryController } from "#src/modules/marketplace/http/controller/CopyFromLibraryController";
import { accountMarketplaceErasure } from "#src/modules/marketplace/erase/eraseAccountMarketplace";
import { SaveToLibraryController } from "#src/modules/marketplace/http/controller/SaveToLibraryController";
import { CopyFromLibraryUseCase } from "#src/modules/marketplace/useCase/CopyFromLibraryUseCase";
import { SaveToLibraryUseCase } from "#src/modules/marketplace/useCase/SaveToLibraryUseCase";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { MarketplaceRepository } from "#src/modules/marketplace/domain/repository/MarketplaceRepository";
import { BuildPackageVersionHandler } from "#src/modules/marketplace/events/BuildPackageVersionHandler";
import { InformPackageAuthorHandler } from "#src/modules/marketplace/events/InformPackageAuthorHandler";
import { InformReporterHandler } from "#src/modules/marketplace/events/InformReporterHandler";
import { AdoptMarketplaceCampaignController } from "#src/modules/marketplace/http/controller/AdoptMarketplaceCampaignController";
import { AdoptMarketplacePackageController } from "#src/modules/marketplace/http/controller/AdoptMarketplacePackageController";
import { GetMarketplaceCoverController } from "#src/modules/marketplace/http/controller/GetMarketplaceCoverController";
import { GetMarketplacePackageController } from "#src/modules/marketplace/http/controller/GetMarketplacePackageController";
import { ListMarketplacePackagesController } from "#src/modules/marketplace/http/controller/ListMarketplacePackagesController";
import { ListOwnMarketplacePackagesController } from "#src/modules/marketplace/http/controller/ListOwnMarketplacePackagesController";
import { PreviewMarketplaceSelectionController } from "#src/modules/marketplace/http/controller/PreviewMarketplaceSelectionController";
import { ReportMarketplacePackageController } from "#src/modules/marketplace/http/controller/ReportMarketplacePackageController";
import { SubmitMarketplacePackageController } from "#src/modules/marketplace/http/controller/SubmitMarketplacePackageController";
import { DeleteMarketplacePackageController } from "#src/modules/marketplace/http/controller/DeleteMarketplacePackageController";
import { registerMarketplaceRoutes } from "#src/modules/marketplace/http/routes/v1/MarketplaceRoutes";
import { marketplacePermissionDefinitions } from "#src/modules/marketplace/permissions/MarketplacePermissions";
import { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";
import { AdoptMarketplaceCampaignUseCase } from "#src/modules/marketplace/useCase/AdoptMarketplaceCampaignUseCase";
import { AdoptMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/AdoptMarketplacePackageUseCase";
import { GetMarketplaceCoverUseCase } from "#src/modules/marketplace/useCase/GetMarketplaceCoverUseCase";
import { GetMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/GetMarketplacePackageUseCase";
import { ListMarketplacePackagesUseCase } from "#src/modules/marketplace/useCase/ListMarketplacePackagesUseCase";
import { ListOwnMarketplacePackagesUseCase } from "#src/modules/marketplace/useCase/ListOwnMarketplacePackagesUseCase";
import { PreviewMarketplaceSelectionUseCase } from "#src/modules/marketplace/useCase/PreviewMarketplaceSelectionUseCase";
import { ReportMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/ReportMarketplacePackageUseCase";
import { SubmitMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/SubmitMarketplacePackageUseCase";
import { DeleteMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/DeleteMarketplacePackageUseCase";
import { NOTIFICATIONS_MODULE_DEPENDENCIES, type NotificationsModuleDependencies } from "#src/modules/notifications/index";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";

/** How often decided reports past their retention are deleted. */
const REPORT_RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

async function registerMarketplaceModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("marketplace", marketplacePermissionDefinitions);

  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const users = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);
  const notifications = container.dependencies.require<NotificationsModuleDependencies>(NOTIFICATIONS_MODULE_DEPENDENCIES);
  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const repository = new MarketplaceRepository();
  const service = new MarketplaceService(
    container.db,
    container.transactionManager,
    repository,
    importExport.packages,
    importExport.updates,
    campaigns.service,
    rulesets.service,
    container.ports.entitlements,
    container.ports.storagePort,
    container.ports.realtime,
    container.ports.eventBus,
    media.service,
    media.accountStorage,
    container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES).service,
    container.config.STORAGE_DOWNLOAD_URL_TTL_SECONDS,
  );

  campaigns.registerCreateStep((tx, created) => service.takeAlong(tx, created));
  container.dependencies.set<MarketplaceModuleDependencies>(MARKETPLACE_MODULE_DEPENDENCIES, {
    offers: { set: (packageId, offered) => service.setOffered(packageId, offered) },
    official: {
      generate: (actorId, input, now) => service.generateOfficial(actorId, input, now),
      renew: (actorId, input, now) => service.renewOfficial(actorId, input, now),
      candidates: (campaignId, assetType) => service.officialCandidates(campaignId, assetType),
    },
  });
  service.registerUsage();
  service.registerLibraryStorage();
  container.accountErasure.register({ module: "marketplace", erase: accountMarketplaceErasure(service) });
  service.registerUpdateSource();
  container.ports.eventBus.register(new BuildPackageVersionHandler(service));
  container.ports.eventBus.register(
    new InformPackageAuthorHandler(
      container.db,
      repository,
      notifications.service,
      users.service,
      container.ports.emailPort,
      container.ports.realtime,
      container.config.FRONTEND_ORIGIN,
    ),
  );
  container.ports.eventBus.register(new InformReporterHandler(container.db, repository, notifications.service));
  container.schedules.register({
    name: "marketplace.reports.retention",
    intervalMs: REPORT_RETENTION_INTERVAL_MS,
    run: (now) => service.deleteExpiredReports(now),
  });

  app.register(async (marketplaceApp) => {
    registerMarketplaceRoutes(marketplaceApp, {
      copyFromLibraryController: new CopyFromLibraryController(new CopyFromLibraryUseCase(service, campaigns.service)),
      saveToLibraryController: new SaveToLibraryController(new SaveToLibraryUseCase(service, campaigns.service)),
      listMarketplacePackagesController: new ListMarketplacePackagesController(new ListMarketplacePackagesUseCase(service, campaigns.service)),
      getMarketplacePackageController: new GetMarketplacePackageController(new GetMarketplacePackageUseCase(service, campaigns.service)),
      getMarketplaceCoverController: new GetMarketplaceCoverController(new GetMarketplaceCoverUseCase(service)),
      listOwnMarketplacePackagesController: new ListOwnMarketplacePackagesController(
        new ListOwnMarketplacePackagesUseCase(service, campaigns.service),
      ),
      previewMarketplaceSelectionController: new PreviewMarketplaceSelectionController(
        new PreviewMarketplaceSelectionUseCase(service, campaigns.service),
      ),
      submitMarketplacePackageController: new SubmitMarketplacePackageController(
        new SubmitMarketplacePackageUseCase(service, campaigns.service),
      ),
      deleteMarketplacePackageController: new DeleteMarketplacePackageController(
        new DeleteMarketplacePackageUseCase(service, campaigns.service),
      ),
      reportMarketplacePackageController: new ReportMarketplacePackageController(
        new ReportMarketplacePackageUseCase(service, campaigns.service),
      ),
      adoptMarketplacePackageController: new AdoptMarketplacePackageController(
        new AdoptMarketplacePackageUseCase(service, campaigns.service),
      ),
      adoptMarketplaceCampaignController: new AdoptMarketplaceCampaignController(
        new AdoptMarketplaceCampaignUseCase(service, campaigns.service),
      ),
    });
  });
}

export const MARKETPLACE_MODULE_DEPENDENCIES = "marketplace.module.dependencies";

/** What other modules use of the marketplace. */
export type MarketplaceModuleDependencies = {
  /** The official module: which official content packages new campaigns may take along. */
  offers: { set: MarketplaceService["setOffered"] };
  /** The official module: official packages made from official content, and their new versions with a new official version. */
  official: {
    generate: MarketplaceService["generateOfficial"];
    renew: MarketplaceService["renewOfficial"];
    candidates: MarketplaceService["officialCandidates"];
  };
};

/**
 * The marketplace: game masters publish content of their campaign or the whole campaign as
 * packages with reviewed versions (frozen files in the export format), others browse and adopt
 * them as imports, report what doesn't belong there. Reviewers decide in the admin website, which
 * writes its decisions to the marketplace tables and `marketplace.package.decided` to the outbox.
 */
export const marketplaceModule: AppModule = {
  name: "marketplace",
  dependencies: ["system", "auth", "users", "campaigns", "ruleset", "notifications", "import-export", "media", "assets"],
  register: registerMarketplaceModule,
};
