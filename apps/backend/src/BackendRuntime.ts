import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import type { FastifyInstance } from "fastify";

import { buildApp } from "#src/app";
import { getEnv, type AppEnv } from "#core/env";
import { createLogger, loggerSettingsFromEnv, type AppLogger } from "#core/log/logger";
import { installProcessErrorHandlers } from "#core/log/processErrors";
import { reportError } from "#core/log/reportError";
import { warnMissingIntegrations } from "#core/runtime/integrations";
import { bootstrapS3Storage } from "#core/runtime/storageBootstrap";
import { ProcessShutdown, shutdownDeadlineMs } from "#core/runtime/shutdown";
import {
  logStartupInfo,
  shouldSuppressStartupInfo,
} from "#core/runtime/startupInfo";

export class BackendRuntime {
  private readonly env: AppEnv;

  private readonly logger: AppLogger;

  private readonly app: FastifyInstance;

  private readonly shutdown: ProcessShutdown;

  constructor(env: AppEnv = getEnv()) {
    this.env = env;
    this.logger = createLogger(loggerSettingsFromEnv(env));
    this.shutdown = new ProcessShutdown({ service: "api", logger: this.logger, deadlineMs: shutdownDeadlineMs(env.NODE_ENV) });
    installProcessErrorHandlers(this.logger, this.shutdown);
    this.shutdown.installSignalHandlers();
    this.app = buildApp({ env, logger: this.logger });
    // Closes the server (running requests end, idle connections close) and the app's pool and Redis.
    this.shutdown.add("api", () => this.app.close());
  }

  /**
   * Starts HTTP server and logs local development endpoints.
   */
  async start(): Promise<void> {
    try {
      warnMissingIntegrations(this.logger, this.env);

      // An unreachable or refusing S3 affects files only; the API starts anyway.
      await bootstrapS3Storage(this.env).catch((error: unknown) => {
        reportError(this.logger, error, "S3 bucket bootstrap failed; files may not work", {
          task: "startup",
        });
      });

      const previousLogLevel = this.app.log.level;

      if (shouldSuppressStartupInfo(previousLogLevel)) {
        this.app.log.level = "warn";
      }

      await this.app.listen({
        host: this.env.HOST,
        port: this.env.PORT,
      });

      if (shouldSuppressStartupInfo(previousLogLevel)) {
        this.app.log.level = previousLogLevel;
      }

      await logStartupInfo(this.app, this.env);
      logEvent(
        LOG_EVENTS.system.processStarted,
        {
          service: "api",
          ...(this.env.SENTRY_RELEASE ? { release: this.env.SENTRY_RELEASE } : {}),
          port: this.env.PORT,
        },
        { logger: this.logger },
      );
    } catch (error) {
      reportError(this.logger, error, "Failed to start server", { task: "startup", fatal: true });
      await this.shutdown.run("STARTUP_FAILURE", 1);
    }
  }
}
