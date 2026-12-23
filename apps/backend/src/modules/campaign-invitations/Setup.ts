import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { CampaignInvitationsRepository } from "#src/modules/campaign-invitations/domain/repository/CampaignInvitationsRepository";
import { registerCampaignInvitationsRoutes } from "#src/modules/campaign-invitations/http/routes/v1/CampaignInvitationsRoutes";
import { campaignInvitationPermissionDefinitions } from "#src/modules/campaign-invitations/permissions/CampaignInvitationsPermissions";
import { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";
import { CreateCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/CreateCampaignInvitationUseCase";
import { ListCampaignInvitationsUseCase } from "#src/modules/campaign-invitations/useCase/ListCampaignInvitationsUseCase";
import { LookupCampaignInvitationTargetUseCase } from "#src/modules/campaign-invitations/useCase/LookupCampaignInvitationTargetUseCase";
import { DeleteCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/DeleteCampaignInvitationUseCase";
import { AcceptCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/AcceptCampaignInvitationUseCase";
import { ListMyCampaignInvitationsUseCase } from "#src/modules/campaign-invitations/useCase/ListMyCampaignInvitationsUseCase";
import { AcceptMyCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/AcceptMyCampaignInvitationUseCase";
import { DeclineCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/DeclineCampaignInvitationUseCase";
import { PreviewCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/PreviewCampaignInvitationUseCase";
import { DeclineMyCampaignInvitationUseCase } from "#src/modules/campaign-invitations/useCase/DeclineMyCampaignInvitationUseCase";
import { CreateCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/CreateCampaignInvitationController";
import { ListCampaignInvitationsController } from "#src/modules/campaign-invitations/http/controller/ListCampaignInvitationsController";
import { LookupCampaignInvitationTargetController } from "#src/modules/campaign-invitations/http/controller/LookupCampaignInvitationTargetController";
import { DeleteCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/DeleteCampaignInvitationController";
import { AcceptCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/AcceptCampaignInvitationController";
import { ListMyCampaignInvitationsController } from "#src/modules/campaign-invitations/http/controller/ListMyCampaignInvitationsController";
import { AcceptMyCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/AcceptMyCampaignInvitationController";
import { DeclineCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/DeclineCampaignInvitationController";
import { PreviewCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/PreviewCampaignInvitationController";
import { DeclineMyCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/DeclineMyCampaignInvitationController";
import {
  CAMPAIGN_MEMBERSHIPS_MODULE_DEPENDENCIES,
  type CampaignMembershipsModuleDependencies,
} from "#src/modules/campaign-memberships/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { CloseInvitationsOfArchivedCampaignHandler } from "#src/modules/campaign-invitations/events/CloseInvitationsOfArchivedCampaignHandler";
import { CloseInvitationsOfReadOnlyCampaignsHandler } from "#src/modules/campaign-invitations/events/CloseInvitationsOfReadOnlyCampaignsHandler";
import { NotifyConfirmedAddressHandler } from "#src/modules/campaign-invitations/events/NotifyConfirmedAddressHandler";
import { NotifyInvitedAccountHandler } from "#src/modules/campaign-invitations/events/NotifyInvitedAccountHandler";
import {
  NOTIFICATIONS_MODULE_DEPENDENCIES,
  type NotificationsModuleDependencies,
} from "#src/modules/notifications/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import {
  USERS_MODULE_DEPENDENCIES,
  type UsersModuleDependencies,
} from "#src/modules/users/index";
import { eraseAccountInvitations } from "#src/modules/campaign-invitations/erase/eraseAccountInvitations";
import { purgeCampaignInvitations } from "#src/modules/campaign-invitations/purge/purgeCampaignInvitations";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";

export const CAMPAIGN_INVITATIONS_MODULE_DEPENDENCIES = "campaignInvitations.module.dependencies";

const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type CampaignInvitationsModuleDependencies = {
  service: PublicService<CampaignInvitationsService>;
};

async function registerCampaignInvitationsModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "campaign-invitations",
    campaignInvitationPermissionDefinitions,
  );

  const campaignsDependencies = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const membershipsDependencies = container.dependencies.require<CampaignMembershipsModuleDependencies>(CAMPAIGN_MEMBERSHIPS_MODULE_DEPENDENCIES);
  const usersDependencies = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);

  const notificationsDependencies = container.dependencies.require<NotificationsModuleDependencies>(NOTIFICATIONS_MODULE_DEPENDENCIES);

  const history = container.requirePort("history");

  const repository = new CampaignInvitationsRepository();
  const service = new CampaignInvitationsService(
    container.db,
    container.transactionManager,
    repository,
    campaignsDependencies.service,
    membershipsDependencies.service,
    usersDependencies,
    container.ports.emailPort,
    container.config.FRONTEND_ORIGIN,
    container.ports.eventBus,
    notificationsDependencies.service,
    () => container.ports.campaignWrites,
  );

  container.schedules.register({ name: "campaignInvitations.retention", intervalMs: RETENTION_INTERVAL_MS, run: (now) => service.deleteClosed(now) });
  container.ports.eventBus.register(new CloseInvitationsOfArchivedCampaignHandler(service));
  container.ports.eventBus.register(new CloseInvitationsOfReadOnlyCampaignsHandler(service));
  container.ports.eventBus.register(
    new NotifyConfirmedAddressHandler(service, notificationsDependencies.service),
  );
  container.ports.eventBus.register(
    new NotifyInvitedAccountHandler(service, notificationsDependencies.service),
  );

  container.dependencies.set<CampaignInvitationsModuleDependencies>(
    CAMPAIGN_INVITATIONS_MODULE_DEPENDENCIES,
    { service },
  );

  campaignsDependencies.purge.register({ module: "campaign-invitations", purge: purgeCampaignInvitations });
  container.accountErasure.register({ module: "campaign-invitations", erase: eraseAccountInvitations });

  app.register(async (campaignInvitationsApp) => {
    registerCampaignInvitationsRoutes(campaignInvitationsApp, {
      createCampaignInvitationController: new CreateCampaignInvitationController(
        new CreateCampaignInvitationUseCase(service),
      ),
      listCampaignInvitationsController: new ListCampaignInvitationsController(
        new ListCampaignInvitationsUseCase(service),
      ),
      lookupCampaignInvitationTargetController: new LookupCampaignInvitationTargetController(
        new LookupCampaignInvitationTargetUseCase(service),
      ),
      deleteCampaignInvitationController: new DeleteCampaignInvitationController(
        new DeleteCampaignInvitationUseCase(service),
      ),
      acceptCampaignInvitationController: new AcceptCampaignInvitationController(
        new AcceptCampaignInvitationUseCase(history, service),
      ),
      listMyCampaignInvitationsController: new ListMyCampaignInvitationsController(
        new ListMyCampaignInvitationsUseCase(
          service,
          container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES).service,
          container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES).service,
        ),
      ),
      acceptMyCampaignInvitationController: new AcceptMyCampaignInvitationController(
        new AcceptMyCampaignInvitationUseCase(history, service),
      ),
      declineMyCampaignInvitationController: new DeclineMyCampaignInvitationController(
        new DeclineMyCampaignInvitationUseCase(service),
      ),
      previewCampaignInvitationController: new PreviewCampaignInvitationController(
        new PreviewCampaignInvitationUseCase(service),
      ),
      declineCampaignInvitationController: new DeclineCampaignInvitationController(
        new DeclineCampaignInvitationUseCase(service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.exclude(
    { module: "campaign-invitations", tables: ["campaign_invitations"], reason: "Invitations name people of this campaign" },
  );
}

export const campaignInvitationsModule: AppModule = {
  name: "campaign-invitations",
  dependencies: [
    "system",
    "auth",
    "history",
    "users",
    "campaigns",
    "import-export",
    "campaign-memberships",
    "notifications",
    "ruleset",
    "media",
  ],
  register: registerCampaignInvitationsModule,
};