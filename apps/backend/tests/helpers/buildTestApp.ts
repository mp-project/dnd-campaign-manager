import type { InjectOptions, Response as InjectResponse } from "light-my-request";

import { appContainerOf, buildApp } from "#src/app";
import type { AppModule } from "#core/app/moduleSystem";
import type { AppPublicPorts } from "#core/app/container";
import { MemoryCacheStore } from "#core/cache/memoryCacheStore";
import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import type { AppEnv } from "#core/env";
import type { AppLogger } from "#core/log/logger";
import type { Redis } from "#core/redis/client";
import { isSysAdminRole, type SystemRole } from "#core/permissions/roles";
import { SUPPORT_EDIT_HEADER } from "#core/campaign/supportView";
import { campaigns } from "#core/db/schema";
import { createUnknownCampaignFactPort } from "#core/app/campaignFactPort";
import { FakeIdentityPort, testIdentityToken } from "#test/helpers/fakeIdentity";
import { createTestEnv } from "#test/helpers/testEnv";

export type TestActor = {
  actorId: string;
  systemRole: SystemRole;
};

type BuildTestAppOptions = {
  env?: Partial<AppEnv>;
  modules?: readonly AppModule[];
  readyProbe?: () => Promise<{ database: boolean; migrations: boolean }>;
  publicPorts?: AppPublicPorts;
  /**
   * Maps identities to `users` rows like production (creating accounts, status, role); requests
   * then go out with `injectAsIdentity`. Off by default, because most tests act as actors without
   * a user row.
   */
  realAccounts?: boolean;
  /** A logger whose lines the test reads (`captureLogs`); silent otherwise. */
  logger?: AppLogger;
  /** Redis for rate limits and caches (`#test/helpers/testRedis`); per process otherwise. */
  redis?: Redis;
};

type TestInjectRequest = InjectOptions;

/** How to reset each open app built in this test file; an app leaves the set when it closes. */
const openTestApps = new Set<() => void>();

/**
 * Resets every open app built with `buildTestApp` (`reset`), so no entry of a row from an earlier
 * test survives the database reset (`tests/setup/integration.ts`) and one app can serve a whole
 * file. A test with Redis empties it with `createTestRedis`.
 */
export function clearTestCaches(): void {
  for (const reset of openTestApps) {
    reset();
  }
}

function createDefaultTestPorts(
  identity: FakeIdentityPort,
  actorRoles: Map<string, SystemRole>,
): AppPublicPorts {
  return {
    identityPort: identity,
    // The identity is the actor itself, with the role the test acts in; tests opt into the real
    // mapping with realAccounts.
    accountPort: {
      resolveActor: async ({ externalUserId }) => {
        const systemRole = actorRoles.get(externalUserId);

        return systemRole ? { actorId: externalUserId, systemRole } : null;
      },
    },
    campaignFactPort: {
      ...createUnknownCampaignFactPort(),
      resolveCampaignAccess: async ({ campaignId, actorId }) => ({
        campaignId,
        rulesetId: "ruleset-default",
        campaignMemberId: actorId ? `member-${actorId}` : null,
        membershipActive: Boolean(actorId),
        // The most permissive role, so the use case decides in tests with this fake.
        campaignRole: actorId ? "OWNER" : null,
      }),
    },
  };
}

export function buildTestApp(options: BuildTestAppOptions = {}) {
  const env = createTestEnv(options.env ?? {});
  const identity = new FakeIdentityPort();
  const actorRoles = new Map<string, SystemRole>();
  const publicPorts: AppPublicPorts = {
    ...createDefaultTestPorts(identity, actorRoles),
    ...(options.publicPorts ?? {}),
  };

  // Files stay in the process (and go with it) unless a test brings its own storage or real S3;
  // the env's local driver would leave every uploaded test file on disk.
  if (!publicPorts.storagePort && env.STORAGE_DRIVER === "local") {
    publicPorts.storagePort = new InMemoryStorage();
  }

  const ownCacheStore =
    !publicPorts.cacheStore && !options.redis ? new MemoryCacheStore() : undefined;

  if (ownCacheStore) {
    publicPorts.cacheStore = ownCacheStore;
  }

  if (options.realAccounts) {
    // The auth module then installs the production account service.
    delete publicPorts.accountPort;
  }

  const buildOptions: {
    env: AppEnv;
    modules?: readonly AppModule[];
    readyProbe: () => Promise<{ database: boolean; migrations: boolean }>;
    publicPorts: AppPublicPorts;
    logger?: AppLogger;
    redis: Redis | null;
  } = {
    redis: options.redis ?? null,
    env,
    readyProbe:
      options.readyProbe ??
      (async () => ({
        database: true,
        migrations: true,
      })),
    publicPorts,
  };

  if (options.modules) {
    buildOptions.modules = options.modules;
  }

  if (options.logger) {
    buildOptions.logger = options.logger;
  }

  const app = buildApp(buildOptions);
  const container = appContainerOf(app);

  /**
   * Forgets what the app remembers in its process (the cache store it got from here, refused
   * identities, noted sessions, feature resolutions, rate-limit counters). Runs before every test
   * with the database reset; the fake identities and actor roles stay, they hold no rows.
   */
  const reset = (): void => {
    ownCacheStore?.clear();
    container.memory.forget();
  };

  openTestApps.add(reset);
  app.addHook("onClose", async () => {
    openTestApps.delete(reset);
  });

  /** The authorization header for an actor; also for requests sent outside `inject`. */
  const authorizationFor = (actor: TestActor): string => {
    actorRoles.set(actor.actorId, actor.systemRole);

    return `Bearer ${testIdentityToken(actor.actorId)}`;
  };

  const injectWith = async (
    authorization: string,
    request: TestInjectRequest,
  ): Promise<InjectResponse> => {
    const existingHeaders =
      (request.headers as Record<string, string | string[] | undefined> | undefined) ?? {};

    return app.inject({
      ...request,
      headers: { ...existingHeaders, authorization },
    }) as Promise<InjectResponse>;
  };

  /**
   * Administrators act in campaigns they don't belong to as after "Bearbeiten erlauben": every
   * campaign unlocked (`SUPPORT_EDIT_HEADER`), unless the request names its own header (a test of
   * the support view sends an empty one).
   */
  const injectAs = async (actor: TestActor, request: TestInjectRequest) => {
    const headers = (request.headers as Record<string, string | string[] | undefined> | undefined) ?? {};
    if (!isSysAdminRole(actor.systemRole) || SUPPORT_EDIT_HEADER in headers) return injectWith(authorizationFor(actor), request);
    const all = await container.db.select({ id: campaigns.id }).from(campaigns);
    return injectWith(authorizationFor(actor), {
      ...request,
      headers: { ...headers, [SUPPORT_EDIT_HEADER]: all.map((row) => row.id).join(",") },
    } as TestInjectRequest);
  };

  /** With `realAccounts`: a request with the session of a provider account. */
  const injectAsIdentity = async (
    externalUserId: string,
    request: TestInjectRequest,
    sessionId?: string,
  ) => injectWith(`Bearer ${testIdentityToken(externalUserId, sessionId)}`, request);

  return {
    app,
    env,
    identity,
    reset,
    authorizationFor,
    injectAs,
    injectAsIdentity,
  };
}
