import type { FastifyInstance } from "fastify";
import { eraseAccountLetters } from "#src/modules/notifications/erase/eraseAccountLetters";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";
import { AnnounceAdminMessageHandler } from "#src/modules/notifications/events/AnnounceAdminMessageHandler";
import { NotificationsRepository } from "#src/modules/notifications/domain/repository/NotificationsRepository";
import { ArchiveNotificationController } from "#src/modules/notifications/http/controller/ArchiveNotificationController";
import { CountUnreadNotificationsController } from "#src/modules/notifications/http/controller/CountUnreadNotificationsController";
import { DeleteNotificationController } from "#src/modules/notifications/http/controller/DeleteNotificationController";
import { GetPushTokenController } from "#src/modules/notifications/http/controller/GetPushTokenController";
import { GetPushTokenUseCase } from "#src/modules/notifications/useCase/GetPushTokenUseCase";
import { ListNotificationsController } from "#src/modules/notifications/http/controller/ListNotificationsController";
import { ReadAllNotificationsController } from "#src/modules/notifications/http/controller/ReadAllNotificationsController";
import { ReadNotificationController } from "#src/modules/notifications/http/controller/ReadNotificationController";
import { RestoreNotificationController } from "#src/modules/notifications/http/controller/RestoreNotificationController";
import { registerNotificationsRoutes } from "#src/modules/notifications/http/routes/v1/NotificationsRoutes";
import { notificationsPermissionDefinitions } from "#src/modules/notifications/permissions/NotificationsPermissions";
import { NotificationsService } from "#src/modules/notifications/service/NotificationsService";
import { ArchiveNotificationUseCase } from "#src/modules/notifications/useCase/ArchiveNotificationUseCase";
import { CountUnreadNotificationsUseCase } from "#src/modules/notifications/useCase/CountUnreadNotificationsUseCase";
import { DeleteNotificationUseCase } from "#src/modules/notifications/useCase/DeleteNotificationUseCase";
import { ListNotificationsUseCase } from "#src/modules/notifications/useCase/ListNotificationsUseCase";
import { ReadAllNotificationsUseCase } from "#src/modules/notifications/useCase/ReadAllNotificationsUseCase";
import { ReadNotificationUseCase } from "#src/modules/notifications/useCase/ReadNotificationUseCase";
import { RestoreNotificationUseCase } from "#src/modules/notifications/useCase/RestoreNotificationUseCase";

export const NOTIFICATIONS_MODULE_DEPENDENCIES = "notifications.module.dependencies";

/**
 * For modules that send letters: `service.deliver` from a durable event handler. The admin website
 * writes team letters through `service.writeAdminLetter` (kernel).
 */
export type NotificationsModuleDependencies = {
  service: PublicService<NotificationsService>;
};

async function registerNotificationsModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "notifications",
    notificationsPermissionDefinitions,
  );

  const service = new NotificationsService(
    container.db,
    new NotificationsRepository(),
    container.ports.realtime,
    container.ports.pushPort,
    container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES),
    container.config.FRONTEND_ORIGIN,
  );

  container.dependencies.set<NotificationsModuleDependencies>(NOTIFICATIONS_MODULE_DEPENDENCIES, {
    service,
  });
  container.ports.eventBus.register(new AnnounceAdminMessageHandler(service));
  container.accountErasure.register({ module: "notifications", erase: eraseAccountLetters });

  app.register(async (notificationsApp) => {
    registerNotificationsRoutes(notificationsApp, {
      listNotificationsController: new ListNotificationsController(
        new ListNotificationsUseCase(service),
      ),
      countUnreadNotificationsController: new CountUnreadNotificationsController(
        new CountUnreadNotificationsUseCase(service),
      ),
      readAllNotificationsController: new ReadAllNotificationsController(
        new ReadAllNotificationsUseCase(service),
      ),
      readNotificationController: new ReadNotificationController(
        new ReadNotificationUseCase(service),
      ),
      archiveNotificationController: new ArchiveNotificationController(
        new ArchiveNotificationUseCase(service),
      ),
      restoreNotificationController: new RestoreNotificationController(
        new RestoreNotificationUseCase(service),
      ),
      deleteNotificationController: new DeleteNotificationController(
        new DeleteNotificationUseCase(service),
      ),
      getPushTokenController: new GetPushTokenController(new GetPushTokenUseCase(service)),
    });
  });
}

export const notificationsModule: AppModule = {
  name: "notifications",
  dependencies: ["system", "auth", "users"],
  register: registerNotificationsModule,
};
