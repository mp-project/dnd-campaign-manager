import type { FastifyInstance } from "fastify";

import { buildApp, appContainerOf } from "#src/app";
import type { Pool } from "pg";

import type { AppContainer, AppPublicPorts } from "#core/app/container";
import { getEnv, type AppEnv } from "#core/env";
import type { AppLogger } from "#core/log/logger";
import { defaultAppModules } from "#src/modules/index";

export type { AppContainer, AppPublicPorts } from "#core/app/container";
export type { IdentityPort, AccountPort } from "#core/auth/identity";
export type { RequestContext } from "#core/http/requestContext";
export { authorized } from "#core/history/authorization";
/** What the domain throws; its 4xx answers (`code`, `details.reason`) are meant for the client. */
export { AppError } from "#core/error/AppError";
export { lockForKey } from "#core/db/advisoryLock";
export { runDatabaseMigrations, createPgPool, createDrizzleDb } from "#core/db/pool";
/** Users are written through the history with this definition and these action names. */
export { trackedUser, USER_ACTIONS } from "#src/modules/users/history/TrackedUser";
export {
  SUBSCRIPTIONS_MODULE_DEPENDENCIES,
  type SubscriptionsModuleDependencies,
} from "#src/modules/subscriptions/index";
export { PLANS, type Plan } from "#core/entitlements/catalog";
export type { ExternalIdentity, ResolvedActor } from "#core/auth/identity";
export { getEnv, type AppEnv } from "#core/env";
export { createLogger, loggerSettingsFromEnv, type AppLogger } from "#core/log/logger";
/** Work for an administrator runs in this, so log lines name them (`actor`) like the API's. */
export { runWithLogContext, type LogContext } from "#core/log/logContext";
export type { AppDatabase } from "#core/db/pool";
export type { DomainEvent } from "#core/events/DomainEvent";
/** The app's tables; the admin website writes them only as `docs/admin-website.md` describes. */
export * as schema from "#core/db/schema";
/**
 * The query builder of these tables: one copy of drizzle-orm, so its operators and the tables'
 * types match.
 */
export * as orm from "drizzle-orm";
export {
  MARKETPLACE_PACKAGE_DECIDED_EVENT,
  type MarketplacePackageDecidedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";
/** Global rule content: `service.global.writer(<asset type>)` writes it with the kind's own rules. */
export {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
  type GlobalContentWriter,
} from "#src/modules/assets/index";
/** Rulesets: `writes.create`, `writes.update`, `writes.delete` (administrators only). */
export {
  RULESET_MODULE_DEPENDENCIES,
  type RulesetModuleDependencies,
} from "#src/modules/ruleset/index";
/** Official versions: `updates.release` and `updates.listReleases`. */
export {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
export {
  CONTENT_VERSION_RELEASED_EVENT,
  type ContentVersionReleasedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";

export type KernelOptions = {
  env?: AppEnv;
  logger?: AppLogger;
  /** Tests: the pool of their database (left open on close) and stand-ins for ports (identity). */
  pool?: Pool;
  publicPorts?: AppPublicPorts;
  /** `null` runs without Redis (caches and limits per process). */
  redis?: null;
};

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
export async function openKernel(options: KernelOptions = {}): Promise<Kernel> {
  const env = options.env ?? getEnv();
  const app: FastifyInstance = buildApp({
    env: { ...env, CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    ...(options.logger ? { logger: options.logger } : {}),
    ...(options.pool ? { pool: options.pool, closePoolOnShutdown: false } : {}),
    ...(options.publicPorts ? { publicPorts: options.publicPorts } : {}),
    ...(options.redis !== undefined ? { redis: options.redis } : {}),
    modules: defaultAppModules,
  });

  await app.ready();

  return { container: appContainerOf(app), close: () => app.close() };
}
