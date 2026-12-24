import type { FastifyInstance } from "fastify";
import { eraseAccountSettings } from "#src/modules/users/erase/eraseAccountSettings";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { trackedUser } from "#src/modules/users/history/TrackedUser";
import { UsersRepository } from "#src/modules/users/domain/repository/UsersRepository";
import { GetMeController } from "#src/modules/users/http/controller/GetMeController";
import { GetMyCampaignOverviewController } from "#src/modules/users/http/controller/GetMyCampaignOverviewController";
import { UpdateMeController } from "#src/modules/users/http/controller/UpdateMeController";
import { UpdateSettingsController } from "#src/modules/users/http/controller/UpdateSettingsController";
import { AcceptTermsController } from "#src/modules/users/http/controller/AcceptTermsController";
import { SeeBetaNoticeController } from "#src/modules/users/http/controller/SeeBetaNoticeController";
import { registerUsersRoutes } from "#src/modules/users/http/routes/v1/UsersRoutes";
import { usersPermissionDefinitions } from "#src/modules/users/permissions/UsersPermissions";
import { UsersService } from "#src/modules/users/service/UsersService";
import { GetMeUseCase } from "#src/modules/users/useCase/GetMeUseCase";
import { GetMyCampaignOverviewUseCase } from "#src/modules/users/useCase/GetMyCampaignOverviewUseCase";
import { GetOneUserByUseCase } from "#src/modules/users/useCase/GetOneUserByUseCase";
import { UpdateMeUseCase } from "#src/modules/users/useCase/UpdateMeUseCase";
import { UpdateSettingsUseCase } from "#src/modules/users/useCase/UpdateSettingsUseCase";
import { AcceptTermsUseCase } from "#src/modules/users/useCase/AcceptTermsUseCase";
import { SeeBetaNoticeUseCase } from "#src/modules/users/useCase/SeeBetaNoticeUseCase";
import { InformLockedAccountHandler } from "#src/modules/users/events/InformLockedAccountHandler";
import { AccountLockExpiry } from "#src/modules/users/service/AccountLockExpiry";

export const USERS_MODULE_DEPENDENCIES = "users.module.dependencies";

const LOCK_EXPIRY_INTERVAL_MS = 60 * 60 * 1000;

export type UsersModuleDependencies = {
  service: PublicService<UsersService>;
  useCases: {
    getOneUserBy: GetOneUserByUseCase;
  };
};

async function registerUsersModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "users",
    usersPermissionDefinitions,
  );

  const history = container.requirePort("history");

  history.register(trackedUser);
  container.accountErasure.register({ module: "users", erase: eraseAccountSettings });

  const repository = new UsersRepository();
  const service = new UsersService(
    container.db,
    container.transactionManager,
    repository,
    container.ports.permissionService,
  );

  container.ports.entitlements.registerUnlimited((accountId) => service.isSystemAccount(accountId));

  container.ports.eventBus.register(
    new InformLockedAccountHandler(container.db, repository, container.ports.emailPort, container.config.FRONTEND_ORIGIN),
  );
  const lockExpiry = new AccountLockExpiry(container.db, repository, history, container.ports.identityPort);
  container.schedules.register({ name: "accounts.locks", intervalMs: LOCK_EXPIRY_INTERVAL_MS, run: (now) => lockExpiry.run(now) });

  container.dependencies.set<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES, {
    service,
    useCases: {
      getOneUserBy: new GetOneUserByUseCase(service),
    },
  });

  app.register(async (usersApp) => {
    registerUsersRoutes(usersApp, {
      getMeController: new GetMeController(new GetMeUseCase(service)),
      updateMeController: new UpdateMeController(new UpdateMeUseCase(service)),
      updateSettingsController: new UpdateSettingsController(new UpdateSettingsUseCase(service)),
      acceptTermsController: new AcceptTermsController(new AcceptTermsUseCase(service)),
      seeBetaNoticeController: new SeeBetaNoticeController(new SeeBetaNoticeUseCase(service)),
      getMyCampaignOverviewController: new GetMyCampaignOverviewController(
        new GetMyCampaignOverviewUseCase(service),
      ),
    });
  });
}

export const usersModule: AppModule = {
  name: "users",
  dependencies: ["system", "auth", "history"],
  register: registerUsersModule,
};
