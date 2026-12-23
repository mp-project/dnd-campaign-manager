import { SESSION_TEXTS } from "#src/modules/sessions/domain/texts";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { ConflictError } from "#core/error/http/index";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  NOTIFICATIONS_MODULE_DEPENDENCIES,
  type NotificationsModuleDependencies,
} from "#src/modules/notifications/index";
import { SessionsRepository } from "#src/modules/sessions/domain/repository/SessionsRepository";
import { GetSessionCalendarController } from "#src/modules/sessions/http/controller/GetSessionCalendarController";
import { RemindSessionController } from "#src/modules/sessions/http/controller/RemindSessionController";
import {
  SESSION_REMINDER_INTERVAL_MS,
  SessionRemindersService,
} from "#src/modules/sessions/service/SessionRemindersService";
import { GetSessionCalendarUseCase } from "#src/modules/sessions/useCase/GetSessionCalendarUseCase";
import { RemindSessionUseCase } from "#src/modules/sessions/useCase/RemindSessionUseCase";
import { InformSessionParticipantsHandler } from "#src/modules/sessions/events/InformSessionParticipantsHandler";
import { NotifySessionStartedHandler } from "#src/modules/sessions/events/NotifySessionStartedHandler";
import { PublishSessionChangesHandler } from "#src/modules/sessions/events/PublishSessionChangesHandler";
import { SESSION_ASSET_ACTIONS } from "#src/modules/sessions/history/TrackedSession";
import { CancelSessionController } from "#src/modules/sessions/http/controller/CancelSessionController";
import { CloseSessionController } from "#src/modules/sessions/http/controller/CloseSessionController";
import { CreateSessionController } from "#src/modules/sessions/http/controller/CreateSessionController";
import { DeleteSessionController } from "#src/modules/sessions/http/controller/DeleteSessionController";
import { GetSessionController } from "#src/modules/sessions/http/controller/GetSessionController";
import { GetSessionUsagesController } from "#src/modules/sessions/http/controller/GetSessionUsagesController";
import { InviteSessionController } from "#src/modules/sessions/http/controller/InviteSessionController";
import { ListMySessionsController } from "#src/modules/sessions/http/controller/ListMySessionsController";
import { ListMySessionsUseCase } from "#src/modules/sessions/useCase/ListMySessionsUseCase";
import { ListSessionsController } from "#src/modules/sessions/http/controller/ListSessionsController";
import { RespondSessionController } from "#src/modules/sessions/http/controller/RespondSessionController";
import { RestoreSessionController } from "#src/modules/sessions/http/controller/RestoreSessionController";
import { UpdateSessionController } from "#src/modules/sessions/http/controller/UpdateSessionController";
import { registerSessionsRoutes } from "#src/modules/sessions/http/routes/v1/SessionsRoutes";
import { sessionsPermissionDefinitions } from "#src/modules/sessions/permissions/SessionsPermissions";
import { eraseAccountSessionResponses } from "#src/modules/sessions/erase/eraseAccountSessionResponses";
import { purgeCampaignSessions } from "#src/modules/sessions/purge/purgeCampaignSessions";
import { SessionsService } from "#src/modules/sessions/service/SessionsService";
import { CancelSessionUseCase } from "#src/modules/sessions/useCase/CancelSessionUseCase";
import { CloseSessionUseCase } from "#src/modules/sessions/useCase/CloseSessionUseCase";
import { CreateSessionUseCase } from "#src/modules/sessions/useCase/CreateSessionUseCase";
import { DeleteSessionUseCase } from "#src/modules/sessions/useCase/DeleteSessionUseCase";
import { GetSessionUsagesUseCase } from "#src/modules/sessions/useCase/GetSessionUsagesUseCase";
import { GetSessionUseCase } from "#src/modules/sessions/useCase/GetSessionUseCase";
import { InviteSessionUseCase } from "#src/modules/sessions/useCase/InviteSessionUseCase";
import { ListSessionsUseCase } from "#src/modules/sessions/useCase/ListSessionsUseCase";
import { RespondSessionUseCase } from "#src/modules/sessions/useCase/RespondSessionUseCase";
import { RestoreSessionUseCase } from "#src/modules/sessions/useCase/RestoreSessionUseCase";
import { UpdateSessionUseCase } from "#src/modules/sessions/useCase/UpdateSessionUseCase";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { sessions } from "#src/modules/sessions/domain/entities/SessionsTable";
import { registerSessionImport } from "#src/modules/sessions/imports/sessionImport";

export const SESSIONS_MODULE_DEPENDENCIES = "sessions.module.dependencies";

/** For the chronicle (which session a moment belongs to) and the game table (starting one, which runs). */
export type SessionsModuleDependencies = {
  service: PublicService<SessionsService>;
  useCases: { getSession: GetSessionUseCase };
};

async function registerSessionsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("sessions", sessionsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const notifications = container.dependencies.require<NotificationsModuleDependencies>(NOTIFICATIONS_MODULE_DEPENDENCIES);
  const users = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new SessionsService(
    container.db,
    container.transactionManager,
    new SessionsRepository(),
    assetsService,
    campaigns.access,
  );

  const reminders = new SessionRemindersService(
    container.db,
    container.transactionManager,
    service.repository,
    container.ports.eventBus,
  );

  history.register(service.trackedSession);
  // Sessions reach the accounts they invite, never through a content share.
  assetsService.registerContentType({
    assetType: "SESSION",
    kind: "STORY",
    texts: SESSION_TEXTS,
    playerView: { schema: z.strictObject({}), load: async () => null },
    assertShareable: async () => {
      throw new ConflictError("Sessions reach their participants, they aren't shared", { reason: "notShareable" });
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: SESSION_ASSET_ACTIONS,
  });
  // An invited participant reads the session (drafts stay with game master and editors).
  assetsService.registerVisibilityProvider({
    name: "invitedSessions",
    visibleIds: (input) => service.invitedAssetIds(input),
  });
  container.ports.eventBus.register(new PublishSessionChangesHandler(container.ports.realtime));
  container.ports.eventBus.register(
    new InformSessionParticipantsHandler(
      service,
      campaigns,
      users.service,
      notifications.service,
      container.ports.emailPort,
      container.config.FRONTEND_ORIGIN,
    ),
  );
  container.ports.eventBus.register(new NotifySessionStartedHandler(service, campaigns, notifications.service));
  assetsService.registerArchiveGuard({
    name: "sessions.running",
    assertCanArchive: (asset, db) => service.assertNotRunning(asset, db),
  });
  campaigns.purge.register({ module: "sessions", purge: purgeCampaignSessions });
  container.accountErasure.register({ module: "sessions", erase: eraseAccountSessionResponses });
  const getSession = new GetSessionUseCase(service, assetsService);
  container.dependencies.set<SessionsModuleDependencies>(SESSIONS_MODULE_DEPENDENCIES, { service, useCases: { getSession } });
  // Reminders before the start and before the answers are due (run by the worker).
  container.schedules.register({
    name: "sessions.reminders",
    intervalMs: SESSION_REMINDER_INTERVAL_MS,
    run: (now) => reminders.runDue(now),
  });

  const useCases = {
    create: new CreateSessionUseCase(history, service.writer, service),
    update: new UpdateSessionUseCase(history, service.writer, service),
    cancel: new CancelSessionUseCase(history, service),
    close: new CloseSessionUseCase(history, service),
  };

  app.register(async (sessionsApp) => {
    registerSessionsRoutes(sessionsApp, {
      listSessionsController: new ListSessionsController(new ListSessionsUseCase(service, assetsService)),
      listMySessionsController: new ListMySessionsController(new ListMySessionsUseCase(service, assetsService, campaigns.service)),
      createSessionController: new CreateSessionController(useCases.create),
      getSessionController: new GetSessionController(getSession),
      updateSessionController: new UpdateSessionController(useCases.update),
      deleteSessionController: new DeleteSessionController(new DeleteSessionUseCase(history, service.writer, service)),
      restoreSessionController: new RestoreSessionController(new RestoreSessionUseCase(history, service.writer, service)),
      getSessionUsagesController: new GetSessionUsagesController(
        new GetSessionUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      inviteSessionController: new InviteSessionController(new InviteSessionUseCase(history, service)),
      cancelSessionController: new CancelSessionController(useCases.cancel),
      closeSessionController: new CloseSessionController(useCases.close),
      remindSessionController: new RemindSessionController(new RemindSessionUseCase(service, reminders)),
      getSessionCalendarController: new GetSessionCalendarController(
        new GetSessionCalendarUseCase(service, assetsService, campaigns.service, container.config.FRONTEND_ORIGIN),
      ),
      respondSessionController: new RespondSessionController(
        new RespondSessionUseCase(service, assetsService, container.ports.realtime),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(
    tableFile("sessions", "sessions", sessions, { content: true, map: (row) => ({ ...row, participantIds: [], attendeeIds: [] }) }),
  );
  importExport.exports.exclude(
    { module: "sessions", tables: ["session_responses", "session_reminders"], reason: "Answers and reminders of the participants, who stay with the campaign" },
  );
  registerSessionImport(importExport, service, useCases);
}

export const sessionsModule: AppModule = {
  name: "sessions",
  dependencies: ["system", "auth", "users", "history", "campaigns", "import-export", "assets", "asset-links", "notifications"],
  register: registerSessionsModule,
};
