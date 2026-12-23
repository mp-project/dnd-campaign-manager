import type { FastifyInstance } from "fastify";
import { eraseAccountReports } from "#src/modules/feedback/erase/eraseAccountReports";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { FeedbackRepository } from "#src/modules/feedback/domain/repository/FeedbackRepository";
import { NotifyTeamHandler } from "#src/modules/feedback/events/NotifyTeamHandler";
import { CreateFeedbackReportController } from "#src/modules/feedback/http/controller/CreateFeedbackReportController";
import { UploadFeedbackScreenshotController } from "#src/modules/feedback/http/controller/UploadFeedbackScreenshotController";
import { registerFeedbackRoutes } from "#src/modules/feedback/http/routes/v1/FeedbackRoutes";
import { feedbackPermissionDefinitions } from "#src/modules/feedback/permissions/FeedbackPermissions";
import { FeedbackService } from "#src/modules/feedback/service/FeedbackService";
import { CreateFeedbackReportUseCase } from "#src/modules/feedback/useCase/CreateFeedbackReportUseCase";
import { UploadFeedbackScreenshotUseCase } from "#src/modules/feedback/useCase/UploadFeedbackScreenshotUseCase";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";

const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Reports of accounts to the team (bug, feedback, help); worked on in the admin website. */
async function registerFeedbackModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("feedback", feedbackPermissionDefinitions);

  const service = new FeedbackService(
    container.db,
    container.transactionManager,
    new FeedbackRepository(),
    container.ports.storagePort,
    container.ports.eventBus,
    container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES).access,
    container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES).service,
  );

  container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES).exports.exclude({
    module: "feedback",
    tables: ["feedback_reports"],
    reason: "reports belong to the account that sent them and to the team",
  });

  container.ports.eventBus.register(new NotifyTeamHandler(service, container.ports.emailPort, container.config.CONTACT_EMAIL_TO));
  container.accountErasure.register({ module: "feedback", erase: eraseAccountReports });
  container.schedules.register({ name: "feedback.cleanup", intervalMs: CLEANUP_INTERVAL_MS, run: (now) => service.cleanup(now) });

  app.register(async (feedbackApp) => {
    feedbackApp.addContentTypeParser("application/octet-stream", { parseAs: "buffer" }, (_request, body, done) => done(null, body));
    registerFeedbackRoutes(feedbackApp, {
      createFeedbackReportController: new CreateFeedbackReportController(new CreateFeedbackReportUseCase(service)),
      uploadFeedbackScreenshotController: new UploadFeedbackScreenshotController(new UploadFeedbackScreenshotUseCase(service)),
    });
  });
}

export const feedbackModule: AppModule = {
  name: "feedback",
  dependencies: ["system", "auth", "users", "campaigns", "import-export"],
  register: registerFeedbackModule,
};
