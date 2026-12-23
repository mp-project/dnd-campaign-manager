import type { FastifyInstance } from "fastify";
import { eraseAccountSubscription } from "#src/modules/subscriptions/erase/eraseAccountSubscription";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { SubscriptionsRepository } from "#src/modules/subscriptions/domain/repository/SubscriptionsRepository";
import { GetMySubscriptionController } from "#src/modules/subscriptions/http/controller/GetMySubscriptionController";
import { registerSubscriptionsRoutes } from "#src/modules/subscriptions/http/routes/v1/SubscriptionsRoutes";
import { subscriptionsPermissionDefinitions } from "#src/modules/subscriptions/permissions/SubscriptionsPermissions";
import {
  PLAN_EXPIRY_INTERVAL_MS,
  SubscriptionsService,
} from "#src/modules/subscriptions/service/SubscriptionsService";
import { GetMySubscriptionUseCase } from "#src/modules/subscriptions/useCase/GetMySubscriptionUseCase";

export const SUBSCRIPTIONS_MODULE_DEPENDENCIES = "subscriptions.module.dependencies";

/** For the admin website (`service.setPlan` through the kernel), later payments. */
export type SubscriptionsModuleDependencies = {
  service: PublicService<SubscriptionsService>;
};

/**
 * The plan of each account. Provides the one plan source of `#core/entitlements`; what a plan
 * allows stays in the catalog there, and the modules that check an entitlement report its usage.
 */
async function registerSubscriptionsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("subscriptions", subscriptionsPermissionDefinitions);

  const service = new SubscriptionsService(
    container.db,
    new SubscriptionsRepository(),
    container.ports.cacheStore,
    container.ports.realtime,
    container.ports.eventBus,
  );

  container.ports.entitlements.registerPlanSource({ findPlan: (accountId) => service.findPlan(accountId) });
  container.dependencies.set<SubscriptionsModuleDependencies>(SUBSCRIPTIONS_MODULE_DEPENDENCIES, { service });
  container.accountErasure.register({ module: "subscriptions", erase: eraseAccountSubscription });
  // Plans that run out by their date (run by the worker).
  container.schedules.register({
    name: "subscriptions.expiry",
    intervalMs: PLAN_EXPIRY_INTERVAL_MS,
    run: (now) => service.announceExpired(now),
  });

  app.register(async (subscriptionsApp) => {
    registerSubscriptionsRoutes(subscriptionsApp, {
      getMySubscriptionController: new GetMySubscriptionController(
        new GetMySubscriptionUseCase(service, container.ports.entitlements),
      ),
    });
  });
}

export const subscriptionsModule: AppModule = {
  name: "subscriptions",
  dependencies: ["system", "auth", "users"],
  register: registerSubscriptionsModule,
};
