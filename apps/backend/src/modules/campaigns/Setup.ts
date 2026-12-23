import type { FastifyInstance } from "fastify";
import { accountMembershipsErasure } from "#src/modules/campaigns/erase/eraseAccountMemberships";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import type { AppModule } from "#core/app/moduleSystem";
import { PublishCampaignChangesHandler } from "#src/modules/campaigns/events/PublishCampaignChangesHandler";
import { PublishCampaignDeletedHandler } from "#src/modules/campaigns/events/PublishCampaignDeletedHandler";
import { InformFormerMembersHandler } from "#src/modules/campaigns/events/InformFormerMembersHandler";
import {
  NOTIFICATIONS_MODULE_DEPENDENCIES,
  type NotificationsModuleDependencies,
} from "#src/modules/notifications/index";
import {
  RULESET_MODULE_DEPENDENCIES,
  type RulesetModuleDependencies,
} from "#src/modules/ruleset/index";
import {
  USERS_MODULE_DEPENDENCIES,
  type UsersModuleDependencies,
} from "#src/modules/users/index";
import { CampaignsRepository } from "#src/modules/campaigns/domain/repository/CampaignsRepository";
import { registerCampaignsRoutes } from "#src/modules/campaigns/http/routes/v1/CampaignsRoutes";
import { campaignsPermissionDefinitions } from "#src/modules/campaigns/permissions/CampaignsPermissions";
import { CampaignAccess } from "#src/modules/campaigns/service/CampaignAccess";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";
import { CampaignPurge } from "#src/modules/campaigns/service/CampaignPurge";
import { PurgeCampaignUseCase } from "#src/modules/campaigns/useCase/PurgeCampaignUseCase";
import { PurgeCampaignController } from "#src/modules/campaigns/http/controller/PurgeCampaignController";
import { ListCampaignsUseCase } from "#src/modules/campaigns/useCase/ListCampaignsUseCase";
import { GetCampaignByIdUseCase } from "#src/modules/campaigns/useCase/GetCampaignByIdUseCase";
import { CreateCampaignUseCase } from "#src/modules/campaigns/useCase/CreateCampaignUseCase";
import { UpdateCampaignUseCase } from "#src/modules/campaigns/useCase/UpdateCampaignUseCase";
import { DeleteCampaignUseCase } from "#src/modules/campaigns/useCase/DeleteCampaignUseCase";
import { RestoreCampaignUseCase } from "#src/modules/campaigns/useCase/RestoreCampaignUseCase";
import { AdvanceCampaignTimeUseCase } from "#src/modules/campaigns/useCase/AdvanceCampaignTimeUseCase";
import { CorrectCampaignTimeUseCase } from "#src/modules/campaigns/useCase/CorrectCampaignTimeUseCase";
import { ListCampaignsController } from "#src/modules/campaigns/http/controller/ListCampaignsController";
import { GetCampaignByIdController } from "#src/modules/campaigns/http/controller/GetCampaignByIdController";
import { CreateCampaignController } from "#src/modules/campaigns/http/controller/CreateCampaignController";
import { UpdateCampaignController } from "#src/modules/campaigns/http/controller/UpdateCampaignController";
import { DeleteCampaignController } from "#src/modules/campaigns/http/controller/DeleteCampaignController";
import { RestoreCampaignController } from "#src/modules/campaigns/http/controller/RestoreCampaignController";
import { AdvanceCampaignTimeController } from "#src/modules/campaigns/http/controller/AdvanceCampaignTimeController";
import { CorrectCampaignTimeController } from "#src/modules/campaigns/http/controller/CorrectCampaignTimeController";
import { GetOwnLibraryController } from "#src/modules/campaigns/http/controller/GetOwnLibraryController";
import { ListWritableCampaignsController } from "#src/modules/campaigns/http/controller/ListWritableCampaignsController";
import { OpenLibraryController } from "#src/modules/campaigns/http/controller/OpenLibraryController";
import { ChooseWritableCampaignsController } from "#src/modules/campaigns/http/controller/ChooseWritableCampaignsController";
import { GetOwnLibraryUseCase } from "#src/modules/campaigns/useCase/GetOwnLibraryUseCase";
import { ListWritableCampaignsUseCase } from "#src/modules/campaigns/useCase/ListWritableCampaignsUseCase";
import { OpenLibraryUseCase } from "#src/modules/campaigns/useCase/OpenLibraryUseCase";
import { ChooseWritableCampaignsUseCase } from "#src/modules/campaigns/useCase/ChooseWritableCampaignsUseCase";
import { CampaignSupportAccess } from "#src/modules/campaigns/service/CampaignSupportAccess";
import { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { AnnounceFreedPlacesHandler } from "#src/modules/campaigns/events/AnnounceFreedPlacesHandler";
import { PublishPlanChangesHandler } from "#src/modules/campaigns/events/PublishPlanChangesHandler";

export const CAMPAIGNS_MODULE_DEPENDENCIES = "campaigns.module.dependencies";

export type CampaignsModuleDependencies = {
  /** Campaign and role lookups for other modules' access rules. */
  access: CampaignAccessPort;
  service: PublicService<CampaignsService>;
  /** Every module with rows of a campaign registers how to delete them for good. */
  purge: CampaignPurge;
  /** Creating a campaign as the owner would (plan limit, slug), for a campaign built from an export. */
  create: Pick<CreateCampaignUseCase, "execute">;
  /** Work in the action that creates a campaign (the official package). */
  registerCreateStep: CreateCampaignUseCase["registerStep"];
  /** Deleting one for good as its game master would (a campaign whose import failed). */
  discard: Pick<PurgeCampaignUseCase, "execute">;
  /** Campaigns being built from an export are read-only (`IMPORTING`); import-export says which. */
  registerImporting: CampaignPlanLimits["registerImporting"];
};

async function registerCampaignsModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "campaigns",
    campaignsPermissionDefinitions,
  );

  const history = container.requirePort("history");

  const repository = new CampaignsRepository();
  const access = new CampaignAccess(repository);
  const service = new CampaignsService(
    container.db,
    container.transactionManager,
    repository,
    access,
    container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES),
    container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES),
    container.ports.permissionService,
  );

  service.rulesetDependencies.service.registerUsage({
    kind: "campaigns",
    count: (db, rulesetId) => repository.countByRuleset(db, rulesetId),
  });

  const planLimits = new CampaignPlanLimits(
    container.db,
    container.transactionManager,
    repository,
    container.ports.entitlements,
    container.ports.realtime,
    container.ports.eventBus,
  );
  planLimits.registerUsage();
  const support = new CampaignSupportAccess(container.db, repository, container.ports.cacheStore);
  // Every writing request on a campaign route asks it (`#core/http/authorization`).
  container.ports.campaignWrites = {
    readOnlyOf: (campaignId) => planLimits.readOnlyOf(campaignId),
    placeToRestore: (campaignId) => planLimits.placeToRestore(campaignId),
    supportViewOf: (campaignId, actor) => support.supportViewOf(campaignId, actor),
    noteSupportAccess: (campaignId, adminId, editing) => support.noteSupportAccess(campaignId, adminId, editing),
  };

  history.register(service.trackedCampaign);
  history.register(service.trackedMembership);
  container.ports.eventBus.register(new PublishCampaignChangesHandler(container.ports.realtime));
  container.ports.eventBus.register(new PublishCampaignDeletedHandler(container.ports.realtime));
  container.ports.eventBus.register(new PublishPlanChangesHandler(planLimits));
  container.ports.eventBus.register(new AnnounceFreedPlacesHandler(container.db, repository, planLimits));

  const notifications = container.dependencies.require<NotificationsModuleDependencies>(
    NOTIFICATIONS_MODULE_DEPENDENCIES,
  );

  container.ports.eventBus.register(
    new InformFormerMembersHandler(
      notifications.service,
      container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES).service,
      container.ports.emailPort,
      container.config.FRONTEND_ORIGIN,
    ),
  );

  const purge = new CampaignPurge();

  container.accountErasure.register({ module: "campaigns", erase: accountMembershipsErasure(container.ports.realtime) });

  const currentCampaignFactPort = container.ports.campaignFactPort;

  if (currentCampaignFactPort) {
    container.ports.campaignFactPort = {
      ...currentCampaignFactPort,
      resolveCampaignAccess: async ({ campaignId, actorId }) =>
        service.resolveCampaignAccess({ campaignId, actorId }),
    };
  }

  const createCampaign = new CreateCampaignUseCase(history, service, planLimits);
  const purgeCampaign = new PurgeCampaignUseCase(service, purge, history, container.ports.eventBus, notifications.service);

  container.dependencies.set<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES, {
    access,
    service,
    purge,
    create: createCampaign,
    registerCreateStep: (step) => createCampaign.registerStep(step),
    discard: purgeCampaign,
    registerImporting: (source) => planLimits.registerImporting(source),
  });

  app.register(async (campaignsApp) => {
    registerCampaignsRoutes(campaignsApp, {
      listCampaignsController: new ListCampaignsController(new ListCampaignsUseCase(service, planLimits)),
      getCampaignByIdController: new GetCampaignByIdController(
        new GetCampaignByIdUseCase(service, planLimits),
      ),
      createCampaignController: new CreateCampaignController(createCampaign),
      updateCampaignController: new UpdateCampaignController(
        new UpdateCampaignUseCase(history, service),
      ),
      restoreCampaignController: new RestoreCampaignController(
        new RestoreCampaignUseCase(history, service, planLimits),
      ),
      deleteCampaignController: new DeleteCampaignController(
        new DeleteCampaignUseCase(history, service),
      ),
      purgeCampaignController: new PurgeCampaignController(purgeCampaign),
      advanceCampaignTimeController: new AdvanceCampaignTimeController(
        new AdvanceCampaignTimeUseCase(history, service),
      ),
      correctCampaignTimeController: new CorrectCampaignTimeController(
        new CorrectCampaignTimeUseCase(history, service),
      ),
      listWritableCampaignsController: new ListWritableCampaignsController(
        new ListWritableCampaignsUseCase(service, planLimits),
      ),
      chooseWritableCampaignsController: new ChooseWritableCampaignsController(
        new ChooseWritableCampaignsUseCase(service, planLimits),
      ),
      getOwnLibraryController: new GetOwnLibraryController(new GetOwnLibraryUseCase(service)),
      openLibraryController: new OpenLibraryController(new OpenLibraryUseCase(service, createCampaign)),
    });
  });
}

export const campaignsModule: AppModule = {
  name: "campaigns",
  dependencies: ["system", "auth", "history", "users", "ruleset", "notifications"],
  register: registerCampaignsModule,
};
