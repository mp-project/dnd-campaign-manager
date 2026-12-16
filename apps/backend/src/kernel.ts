import type { FastifyInstance } from "fastify";

import { buildApp, appContainerOf } from "#src/app";
import type { AppContainer } from "#core/app/container";
import { getEnv, type AppEnv } from "#core/env";
import type { AppLogger } from "#core/log/logger";
import { defaultAppModules } from "#src/modules/index";

export type { AppContainer } from "#core/app/container";
export type { ExternalIdentity, ResolvedActor } from "#core/auth/identity";
export { getEnv, type AppEnv } from "#core/env";
export { createLogger, loggerSettingsFromEnv, type AppLogger } from "#core/log/logger";

/** The domain opened by `openKernel`: the modules' wiring, closed with `close`. */
export type Kernel = {
  container: AppContainer;
  close(): Promise<void>;
};

/**
 * The domain of this app for another backend on the same database (the admin website): every
 * module wired as in the API, without serving requests, so writes run through the history, the
 * content checks and the outbox like the app's own. Start-up work stays with the app (default
 * rulesets, the reference index), and nothing migrates. Its process must not resolve this
 * package with the `development` condition, which points the subpath imports at the sources.
 */
export async function openKernel(options: { env?: AppEnv; logger?: AppLogger } = {}): Promise<Kernel> {
  const env = options.env ?? getEnv();
  const app: FastifyInstance = buildApp({
    env: { ...env, CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    ...(options.logger ? { logger: options.logger } : {}),
    modules: defaultAppModules,
  });

  await app.ready();

  return { container: appContainerOf(app), close: () => app.close() };
}
