import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { RequestAccountDeletionController } from "#src/modules/account-deletion/http/controller/RequestAccountDeletionController";
import { registerAccountDeletionRoutes } from "#src/modules/account-deletion/http/routes/v1/AccountDeletionRoutes";
import { accountDeletionPermissionDefinitions } from "#src/modules/account-deletion/permissions/AccountDeletionPermissions";
import { AccountDeletionService } from "#src/modules/account-deletion/service/AccountDeletionService";
import { RequestAccountDeletionUseCase } from "#src/modules/account-deletion/useCase/RequestAccountDeletionUseCase";
import { AUTH_MODULE_DEPENDENCIES, type AuthModuleDependencies } from "#src/modules/auth/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";

const DELETION_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Deleting accounts: the account asks (`POST /me/deletion`), the identity provider or an
 * administrator (admin website) deletes it; `accounts.deletion` erases and later anonymizes it.
 */
async function registerAccountDeletionModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("account-deletion", accountDeletionPermissionDefinitions);

  const accounts = container.dependencies.require<AuthModuleDependencies>(AUTH_MODULE_DEPENDENCIES).accounts;
  const users = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);
  const service = new AccountDeletionService(
    container.transactionManager,
    accounts,
    container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES),
    container.accountErasure,
    container.requirePort("history"),
    {
      identity: container.ports.identityPort,
      push: container.ports.pushPort,
      presence: container.ports.presence,
    },
  );

  container.schedules.register({ name: "accounts.deletion", intervalMs: DELETION_INTERVAL_MS, run: (now) => service.run(now) });

  app.register(async (accountDeletionApp) => {
    registerAccountDeletionRoutes(accountDeletionApp, {
      requestAccountDeletionController: new RequestAccountDeletionController(
        new RequestAccountDeletionUseCase(accounts, users.useCases.getOneUserBy),
      ),
    });
  });
}

export const accountDeletionModule: AppModule = {
  name: "account-deletion",
  dependencies: ["system", "auth", "users", "campaigns", "history"],
  register: registerAccountDeletionModule,
};
