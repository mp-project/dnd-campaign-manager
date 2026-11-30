import { createHash } from "node:crypto";

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

/**
 * How a GET route may be kept by the browser (`config.cache`); modules never set the header
 * themselves. Every API answer is per account, so all of them are `private`.
 * - `revalidate` (default): kept, but asked again every time; an unchanged answer comes back as
 *   `304 Not Modified` without body (ETag from the answer itself, so it also differs per role).
 * - `static`: rarely changing reference data (rulesets); kept for a few minutes without asking.
 * - `private`: never stored (account, letters, history, signed links): shared browsers keep nothing.
 */
export type RouteCachePolicy = "revalidate" | "static" | "private";

const STATIC_MAX_AGE_SECONDS = 300;

const CACHE_CONTROL: Record<RouteCachePolicy, string> = {
  revalidate: "private, no-cache",
  static: `private, max-age=${STATIC_MAX_AGE_SECONDS}`,
  private: "private, no-store",
};

/** A weak validator: the same JSON for the same viewer gives the same tag. */
function etagOf(body: string | Buffer): string {
  return `W/"${createHash("sha1").update(body).digest("base64url")}"`;
}

function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;

  return ifNoneMatch
    .split(",")
    .map((value) => value.trim())
    .some((value) => value === "*" || value === etag || value.replace(/^W\//, "") === etag.replace(/^W\//, ""));
}

function policyOf(request: FastifyRequest): RouteCachePolicy {
  return request.routeOptions.config?.cache ?? "revalidate";
}

/**
 * Sets `Cache-Control` on successful GET answers under the API prefix and answers repeated
 * requests for an unchanged answer with 304. Errors and other methods keep what they have; a route
 * that set its own header keeps it.
 */
export function registerHttpCache(app: FastifyInstance, options: { prefix: string }): void {
  app.addHook("onSend", async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    if (request.method !== "GET" || reply.statusCode !== 200 || !request.url.startsWith(options.prefix)) {
      return payload;
    }

    if (reply.hasHeader("cache-control")) {
      return payload;
    }

    const policy = policyOf(request);

    reply.header("cache-control", CACHE_CONTROL[policy]);

    // Only complete bodies get a tag (streams and redirects don't); stored nowhere, nothing to check.
    if (policy === "private" || !(typeof payload === "string" || Buffer.isBuffer(payload))) {
      return payload;
    }

    const etag = etagOf(payload);

    reply.header("etag", etag);

    if (matches(request.headers["if-none-match"], etag)) {
      reply.code(304);
      reply.removeHeader("content-type");
      reply.removeHeader("content-length");

      return "";
    }

    return payload;
  });
}
