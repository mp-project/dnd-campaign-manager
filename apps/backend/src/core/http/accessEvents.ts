import type { FastifyRequest } from "fastify";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { clientIpHash } from "#core/log/requestLog";

import type { RouteAccessConfig } from "#core/http/authorization";

const hiddenByRights = new WeakSet<FastifyRequest>();

/** The authorization hook hid the target as missing: the 404 is logged as a refused access. */
export function markHiddenByRights(request: FastifyRequest): void {
  hiddenByRights.add(request);
}

/**
 * Logs a refused access (403, and 404 when the rights check hid the target: attempts on foreign
 * content) or a rate limit for an error answer; other answers write nothing here.
 */
export function logAccessOutcome(
  request: FastifyRequest,
  answer: { statusCode: number; code: string; details?: unknown },
): void {
  const ipHash = clientIpHash(request);
  const route = request.routeOptions.url ?? null;
  const details = (answer.details ?? {}) as { reason?: unknown; retryAfterSeconds?: unknown };

  if (answer.code === "RATE_LIMITED") {
    logEvent(
      LOG_EVENTS.security.rateLimited,
      {
        method: request.method,
        route,
        ...(ipHash ? { ipHash } : {}),
        ...(typeof details.retryAfterSeconds === "number" ? { retryAfterSeconds: details.retryAfterSeconds } : {}),
      },
      { outcome: "denied" },
    );
    return;
  }

  const hidden = answer.statusCode === 404 && hiddenByRights.has(request);

  if (answer.statusCode !== 403 && !hidden) {
    return;
  }

  const config = (request.routeOptions.config as RouteAccessConfig | undefined) ?? {};

  logEvent(
    LOG_EVENTS.security.accessDenied,
    {
      method: request.method,
      route,
      permission: config.permission?.key ?? null,
      status: answer.statusCode,
      code: answer.code,
      ...(ipHash ? { ipHash } : {}),
      hidden,
      ...(typeof details.reason === "string" ? { reason: details.reason } : {}),
    },
    { outcome: "denied" },
  );
}
