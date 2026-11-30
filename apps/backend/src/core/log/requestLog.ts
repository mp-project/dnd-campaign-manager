import { createHmac, randomBytes } from "node:crypto";
import { AsyncResource } from "node:async_hooks";

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import type { AppEnv } from "#core/env";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { runWithLogContext, type LogContext } from "#core/log/logContext";
import type { LogLevel } from "#core/log/logger";

/** Probes of the orchestration; never logged. */
const PROBE_ROUTES = new Set(["/health", "/ready", "/api/v1/ping"]);

/** A request taking longer is logged as `request.slow`. */
export const SLOW_REQUEST_MS = 1000;

const errorCodes = new WeakMap<FastifyRequest, string>();
const logContexts = new WeakMap<FastifyRequest, LogContext>();
const asyncResources = new WeakMap<FastifyRequest, AsyncResource>();

let hashIp: ((ip: string) => string) | undefined;

/** The code of the error envelope sent for this request, for its request line. */
export function markResponseError(request: FastifyRequest, code: string): void {
  errorCodes.set(request, code);
}

/** The client address as a keyed hash (for refused accesses and rate limits); never the address. */
export function clientIpHash(request: FastifyRequest): string | undefined {
  return hashIp?.(request.ip);
}

/** 5xx is an error, 400/413/429 can point at a broken or abusive client; the rest is normal. */
export function requestLogLevel(statusCode: number): LogLevel {
  if (statusCode >= 500) return "error";
  if (statusCode === 400 || statusCode === 413 || statusCode === 429) return "warn";
  return "info";
}

function createIpHasher(secret: string | undefined): (ip: string) => string {
  // Without a configured key the hashes only match within one process, which is still enough to
  // spot one client hammering the API.
  const key = secret ?? randomBytes(32).toString("hex");

  return (ip) => createHmac("sha256", key).update(ip).digest("hex").slice(0, 16);
}

/**
 * Request id and actor for every line written while a request runs. Requests themselves are not
 * logged (traces and metrics show them): only a slow one (`request.slow`), and every one with
 * `LOG_REQUESTS` (`request.completed`, local troubleshooting). Fastify's own request lines stay off.
 *
 * Register before the auth and context plugins: the context opens in the first `onRequest` hook,
 * and the actor and campaign are filled in after they are known.
 */
export function registerRequestLogging(app: FastifyInstance, env: AppEnv): void {
  hashIp = createIpHasher(env.LOG_IP_HASH_SECRET);

  app.addHook("onRequest", (request, _reply, done) => {
    const context: LogContext = {
      requestId: request.id,
      logger: app.log,
    };

    logContexts.set(request, context);
    runWithLogContext(context, () => {
      // Body parsing runs outside the hook chain and loses the context; `preValidation` enters it
      // again through this resource (the approach of @fastify/request-context).
      asyncResources.set(request, new AsyncResource("request-log-context"));
      done();
    });
  });

  app.addHook("preValidation", (request, _reply, done) => {
    const resource = asyncResources.get(request);

    if (resource) {
      resource.runInAsyncScope(done, request.raw);
    } else {
      done();
    }
  });

  app.addHook("onResponse", async (request: FastifyRequest, reply: FastifyReply) => {
    const route = request.routeOptions.url;
    const context = logContexts.get(request);
    const durationMs = Math.round(reply.elapsedTime);
    const slow = durationMs > SLOW_REQUEST_MS;

    if (!context || (route !== undefined && PROBE_ROUTES.has(route)) || (!slow && !env.LOG_REQUESTS)) return;

    const errorCode = errorCodes.get(request);
    const content = {
      id: request.id,
      method: request.method,
      route: route ?? null,
      status: reply.statusCode,
      durationMs,
      ...(errorCode ? { code: errorCode } : {}),
    };

    runWithLogContext(context, () =>
      slow
        ? logEvent(LOG_EVENTS.request.slow, content)
        : logEvent(LOG_EVENTS.request.completed, content, { level: requestLogLevel(reply.statusCode) }),
    );
  });
}

/**
 * Adds actor and campaign to the request's log context. Register after the request and campaign
 * context plugins, so their `preValidation` hooks ran first.
 */
export function registerRequestLogActor(app: FastifyInstance): void {
  app.addHook("preValidation", async (request) => {
    const context = logContexts.get(request);

    if (!context) {
      return;
    }

    context.userId = request.requestContext?.actorId ?? null;
    context.campaignId = request.campaignContext?.campaignId ?? null;
    context.systemRole = request.requestContext?.actorId ? request.requestContext.systemRole : null;
    context.campaignRole = request.campaignContext?.campaignRole ?? null;
  });
}
