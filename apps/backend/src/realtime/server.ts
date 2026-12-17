import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";

import { createAdapter } from "@socket.io/redis-streams-adapter";
import { Server } from "socket.io";

import { createCacheStore } from "#core/cache/index";
import { createDrizzleDb, createPgPool, createTransactionManager } from "#core/db/pool";
import { getEnv } from "#core/env";
import { createLogger, loggerSettingsFromEnv } from "#core/log/logger";
import { installProcessErrorHandlers } from "#core/log/processErrors";
import { REALTIME_PATH } from "#core/realtime/messages";
import { createPresenceRecorder, PRESENCE_BEAT_MS } from "#core/realtime/presence";
import { closeRedisClient, createRedisClient } from "#core/redis/client";
import { warnMissingIntegrations } from "#core/runtime/integrations";
import { ProcessShutdown, shutdownDeadlineMs } from "#core/runtime/shutdown";
import { appMetrics, observeGauges } from "#core/telemetry/metrics";
import { AccountRepository } from "#src/modules/auth/domain/repository/AccountRepository";
import { AccountCache } from "#src/modules/auth/service/AccountCache";
import { AccountService } from "#src/modules/auth/service/AccountService";
import { createIdentityPortFromEnv } from "#src/modules/auth/service/identityFromEnv";
import { CampaignsRepository } from "#src/modules/campaigns/domain/repository/CampaignsRepository";
import { attachRealtimeGateway, type RealtimeServer } from "#src/realtime/RealtimeGateway";

/**
 * A short interruption (mobile network, sleeping tab) is bridged: the adapter keeps the socket's
 * rooms and the messages it missed, and the client gets them on reconnect. After that the client
 * loads its data again.
 */
const RECOVERY_WINDOW_MS = 2 * 60 * 1000;

/** Probes of the cluster and compose. Socket.IO answers its own path before this listener. */
function answerProbe(request: IncomingMessage, response: ServerResponse): void {
  if (request.url === "/health" || request.url === "/ready") {
    response.writeHead(200, { "content-type": "application/json" }).end('{"status":"ok"}');
    return;
  }

  response.writeHead(404).end();
}

/**
 * The realtime gateway: a process of its own, so a deploy of the API keeps the connections. It
 * holds the sockets, checks the session and campaign roles like the API (same identity provider,
 * account service and campaign access) and passes on what the API and the workers send through
 * Redis Streams. While Redis is not connected it refuses connections, so clients keep their own
 * checks instead of waiting for messages that can't arrive.
 */
async function runGateway(): Promise<void> {
  const env = getEnv();
  const logger = createLogger(loggerSettingsFromEnv(env));
  const pool = createPgPool(env.DATABASE_URL);
  const db = createDrizzleDb(pool);
  const cacheRedis = env.REDIS_URL ? createRedisClient(env.REDIS_URL, logger, "realtime") : undefined;
  const adapterRedis = env.REDIS_URL
    ? createRedisClient(env.REDIS_URL, logger, "realtime-adapter", { blocking: true })
    : undefined;
  const identityPort = createIdentityPortFromEnv(env, logger);
  const accountService = new AccountService(
    db,
    createTransactionManager(db),
    new AccountRepository(),
    identityPort,
    new AccountCache(createCacheStore(cacheRedis)),
    { bootstrapMaintainerEmail: env.BOOTSTRAP_MAINTAINER_EMAIL },
  );
  const campaigns = new CampaignsRepository();
  const httpServer = createServer(answerProbe);
  const io: RealtimeServer = new Server(httpServer, {
    path: REALTIME_PATH,
    cors: {
      origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(",").map((value) => value.trim()),
      credentials: true,
    },
    // Messages are references, never large.
    maxHttpBufferSize: 16 * 1024,
    connectionStateRecovery: { maxDisconnectionDuration: RECOVERY_WINDOW_MS, skipMiddlewares: false },
    ...(adapterRedis ? { adapter: createAdapter(adapterRedis) } : {}),
  });

  const shutdown = new ProcessShutdown({ service: "realtime", logger, deadlineMs: shutdownDeadlineMs(env.NODE_ENV) });

  installProcessErrorHandlers(logger, shutdown);
  shutdown.installSignalHandlers();
  // Steps run last registered first: sockets and server, then Redis, then the database.
  shutdown.add("database", () => pool.end());
  if (cacheRedis) shutdown.add("redis", () => closeRedisClient(cacheRedis));
  if (adapterRedis) shutdown.add("redis-adapter", () => closeRedisClient(adapterRedis));
  // Clients reconnect to another instance or to this one after the restart.
  shutdown.add("sockets", () => io.close());
  warnMissingIntegrations(logger, env, ["clerk", "redis"]);

  // Named in every environment (the general Redis warning is only for stage and production):
  // without Redis this gateway refuses every connection.
  if (!adapterRedis) {
    logger.warn(
      { integration: "realtime", missing: ["REDIS_URL"] },
      "Realtime gateway has no Redis: connections are refused, there are no live updates",
    );
  }

  // Rooms of this gateway (accounts and campaigns; Socket.IO adds one per socket, left out).
  const stopObserving = observeGauges([appMetrics.realtime.rooms], (record) => {
    const rooms = io.of("/").adapter.rooms;
    const sockets = io.of("/").sockets;
    record(appMetrics.realtime.rooms, [...rooms.keys()].filter((room) => !sockets.has(room)).length);
  });
  shutdown.add("metrics", stopObserving);

  attachRealtimeGateway(io, {
    identityPort,
    accountPort: accountService,
    resolveCampaignAccess: ({ campaignId, actorId }) =>
      campaigns.resolveCampaignAccess({ db, campaignId, actorId }),
    logger,
    // Without Redis nothing the API sends arrives here.
    isAvailable: () => adapterRedis?.status === "ready",
  });

  // Who has the app open (read by the admin website): marked on connecting, then on every beat.
  if (cacheRedis) {
    const presence = createPresenceRecorder(cacheRedis);
    const note = (accountIds: Iterable<string>) =>
      presence.seen(accountIds).catch((error: unknown) => logger.warn({ err: error }, "Presence not noted"));
    io.on("connection", (socket) => void note([socket.data.actorId]));
    const beat = setInterval(
      () => void note([...io.of("/").sockets.values()].map((socket) => socket.data.actorId)),
      PRESENCE_BEAT_MS,
    );
    shutdown.add("presence", () => clearInterval(beat));
  }

  httpServer.listen(env.REALTIME_PORT, env.HOST, () => {
    logEvent(LOG_EVENTS.system.processStarted, { service: "realtime", port: env.REALTIME_PORT }, { logger });
  });
}

const isInvokedDirectly = process.argv[1]
  ? fileURLToPath(import.meta.url) === process.argv[1]
  : false;

if (isInvokedDirectly) {
  void runGateway();
}
