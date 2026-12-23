import type { ContentLanguagePort } from "#core/content/shownLanguage";
import { AccountErasure } from "#core/account/accountErasure";
import { createScheduledTasks, type ScheduledTasks } from "#core/app/scheduledTasks";
import type { HistoryPort } from "#core/history/types";
import type { CampaignRole } from "#core/http/requestContext";
import type { AccountPort, IdentityPort } from "#core/auth/identity";
import type { Pool } from "pg";

import {
  createDrizzleDb,
  createTransactionManager,
  type AppDatabase,
  type TransactionManager,
} from "#core/db/pool";
import type { AppEnv } from "#core/env";
import { getErrorReporter, type ErrorReporter } from "#core/log/errorReporter";
import {
  createPermissionService,
  type PermissionService,
} from "#core/permissions/service";
import {
  createUnknownCampaignFactPort,
  type CampaignFactPort as BaseCampaignFactPort,
} from "#core/app/campaignFactPort";
import {
  createStoragePortFromEnv,
  type StoragePort,
} from "#core/storage";
import { createEmailPortFromEnv, type EmailPort } from "#core/email/index";
import { createCacheStore, type CacheStore } from "#core/cache/index";
import type { Redis } from "#core/redis/client";
import { InProcessEventBus, type EventBus } from "#core/events/EventBus";
import { createPushPortFromEnv, type PushPort } from "#core/push/index";
import { createRealtimeBroker, type RealtimeBroker } from "#core/realtime/index";
import { createPresencePort, type PresencePort } from "#core/realtime/presence";
import type { CampaignWritesPort } from "#core/campaign/campaignWrites";
import { createEntitlementsPort, type EntitlementsPort } from "#core/entitlements/index";
import { createProcessMemory, type ProcessMemory } from "#core/app/processMemory";
import type { FastifyBaseLogger } from "fastify";

export type CampaignAccessFacts = {
  campaignId: string;
  rulesetId: string;
  campaignMemberId: string | null;
  membershipActive: boolean;
  /** Null when the actor is neither owner nor active member. */
  campaignRole: CampaignRole | null;
};

type CampaignFactPort = {
  hasVisitedLocation: BaseCampaignFactPort["hasVisitedLocation"];
  hasMetNpc: BaseCampaignFactPort["hasMetNpc"];
  hasResolvedEncounter: BaseCampaignFactPort["hasResolvedEncounter"];
  isQuestCompleted: BaseCampaignFactPort["isQuestCompleted"];
  resolveCampaignAccess(input: {
    campaignId: string;
    actorId: string | null;
  }): Promise<CampaignAccessFacts | null>;
};

export type AppPublicPorts = {
  permissionService?: PermissionService;
  campaignFactPort?: CampaignFactPort;
  storagePort?: StoragePort;
  emailPort?: EmailPort;
  /** Shared through Redis when the app has one, else per process. */
  cacheStore?: CacheStore;
  /** Set by the history module during registration. */
  history?: HistoryPort;
  /** The identity provider; set by the auth module unless provided. Without it nobody is signed in. */
  identityPort?: IdentityPort;
  /** Maps identities to local accounts; set by the auth module unless provided. */
  accountPort?: AccountPort;
  /** Unexpected errors besides the log; the one installed for the process unless provided. */
  errorReporter?: ErrorReporter;
  /** Domain events after the commit, in this process; see `#core/events`. */
  eventBus?: EventBus;
  /** Live updates to the realtime gateway (through Redis; without it nothing is sent). */
  realtime?: RealtimeBroker;
  /** Push messages to accounts (Pusher Beams; without settings nothing is sent). */
  pushPort?: PushPort;
  /** What each account's plan allows; the subscriptions module registers where plans come from. */
  entitlements?: EntitlementsPort;
  /** When accounts were last seen with the app open (realtime presence; nobody without Redis). */
  presence?: PresencePort;
  /** Whether a campaign is read-only (archived, over its owner's plan); set by the campaigns module. */
  campaignWrites?: CampaignWritesPort;
  /** The language a campaign's content is shown and written in; set by the campaign settings module. */
  contentLanguage?: ContentLanguagePort;
};

type DependencyRegistry = {
  set<T>(token: string, dependency: T): void;
  get<T>(token: string): T | undefined;
  require<T>(token: string): T;
};

/** Ports the container always sets (defaults unless overridden); `history`, `identityPort` and `accountPort` come from modules. */
type AppPorts = AppPublicPorts & {
  permissionService: PermissionService;
  campaignFactPort: CampaignFactPort;
  storagePort: StoragePort;
  emailPort: EmailPort;
  errorReporter: ErrorReporter;
  eventBus: EventBus;
  cacheStore: CacheStore;
  realtime: RealtimeBroker;
  pushPort: PushPort;
  entitlements: EntitlementsPort;
  presence: PresencePort;
};

export type AppContainer = {
  config: AppEnv;
  pool: Pool;
  db: AppDatabase;
  transactionManager: TransactionManager;
  /** Overrides replace the always-set ports, but can't leave them out. */
  ports: AppPorts;
  /**
   * A port another module sets (`history`, `identityPort`, `accountPort`) that this one can't work
   * without; throws at registration when it is missing, so a module never starts half wired.
   */
  requirePort<K extends keyof AppPorts>(name: K): NonNullable<AppPorts[K]>;
  dependencies: DependencyRegistry;
  /** In-process shortcuts beyond the cache store, which tests forget between cases. */
  memory: ProcessMemory;
  /** Regular work of the modules, run by the worker only. */
  schedules: ScheduledTasks;
  /** What deleting an account removes, step by step of the modules (`#core/account/accountErasure`). */
  accountErasure: AccountErasure;
};

type CreateAppContainerParams = {
  config: AppEnv;
  pool: Pool;
  /** The app's Redis client; without it the ports that would use it work per process. */
  redis?: Redis;
  /** For errors of event handlers; without it they go to the log of the current request. */
  logger?: FastifyBaseLogger;
  publicPorts?: AppPublicPorts;
};

function createDependencyRegistry(): DependencyRegistry {
  const entries = new Map<string, unknown>();

  return {
    set: (token, dependency) => {
      entries.set(token, dependency);
    },
    get: <T>(token: string) => {
      return entries.get(token) as T | undefined;
    },
    require: <T>(token: string) => {
      const dependency = entries.get(token);

      if (dependency === undefined) {
        throw new Error(`Missing dependency registration for '${token}'`);
      }

      return dependency as T;
    },
  };
}

/**
 * Creates the application DI container with default core ports when not overridden.
 *
 * @param params Runtime config, database pool, and optional port overrides.
 * @returns Fully initialized application container.
 */
export function createAppContainer(params: CreateAppContainerParams): AppContainer {
  const db = createDrizzleDb(params.pool);
  const permissionService =
    params.publicPorts?.permissionService ?? createPermissionService();
  const campaignFactPort =
    params.publicPorts?.campaignFactPort ?? {
      ...createUnknownCampaignFactPort(),
      resolveCampaignAccess: async () => null,
    };
  const storagePort =
    params.publicPorts?.storagePort ?? createStoragePortFromEnv(params.config);
  const emailPort =
    params.publicPorts?.emailPort ?? createEmailPortFromEnv(params.config);
  const errorReporter = params.publicPorts?.errorReporter ?? getErrorReporter();
  const cacheStore = params.publicPorts?.cacheStore ?? createCacheStore(params.redis);
  const eventBus =
    params.publicPorts?.eventBus ?? new InProcessEventBus(params.logger, errorReporter);
  const realtime =
    params.publicPorts?.realtime ??
    createRealtimeBroker(params.redis, params.logger ?? { warn: () => undefined });
  const pushPort = params.publicPorts?.pushPort ?? createPushPortFromEnv(params.config);

  const entitlements = params.publicPorts?.entitlements ?? createEntitlementsPort();
  const presence = params.publicPorts?.presence ?? createPresencePort(params.redis);

  const ports: AppPorts = {
    ...params.publicPorts,
    permissionService,
    campaignFactPort,
    storagePort,
    emailPort,
    errorReporter,
    cacheStore,
    eventBus,
    realtime,
    pushPort,
    entitlements,
    presence,
  };

  return {
    config: params.config,
    pool: params.pool,
    db,
    transactionManager: createTransactionManager(db),
    dependencies: createDependencyRegistry(),
    memory: createProcessMemory(),
    schedules: createScheduledTasks(),
    accountErasure: new AccountErasure(),
    ports,
    requirePort: (name) => {
      const port = ports[name];

      if (port === undefined || port === null) {
        throw new Error(`Missing port '${name}'`);
      }

      return port;
    },
  };
}
