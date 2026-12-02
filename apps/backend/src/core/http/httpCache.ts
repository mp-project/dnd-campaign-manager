import { createHash } from "node:crypto";

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

/**
 * How a GET route may be kept by the browser (`config.cache`); modules never set the header
 * themselves. Every API answer is per account, so all of them are `private`.
 * - `revalidate` (default): kept, but asked again every time; an unchanged answer comes back as
 *   `304 Not Modified` without body (ETag from the answer itself, so it also differs per role).
 * - `static`: rarely changing reference data (rulesets); kept for a few minutes without asking.
 * - `private`: never stored (account, letters, history, handed-out links): shared browsers keep
 *   nothing.
 * - `signedLink`: media content behind a short-lived signed link, as a redirect to it or streamed;
 *   kept as long as such a link is guaranteed to work (`STORAGE_DOWNLOAD_URL_TTL_SECONDS`), so a
 *   revoked right ends when the link does.
 */
export type RouteCachePolicy = "revalidate" | "static" | "private" | "signedLink";

export type HttpCacheOptions = {
  /** Only answers under this path get a header. */
  prefix: string;
  /** How long a signed media link works, in seconds. */
  signedLinkMaxAgeSeconds: number;
};

const STATIC_MAX_AGE_SECONDS = 300;

/** Policies whose answers carry a tag of their own body, so the browser can ask with it. */
const TAGGED_POLICIES: ReadonlySet<RouteCachePolicy> = new Set(["revalidate", "static"]);

const REDIRECT_STATUS_CODES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

function cacheControlOf(options: HttpCacheOptions): Record<RouteCachePolicy, string> {
  return {
    revalidate: "private, no-cache",
    static: `private, max-age=${STATIC_MAX_AGE_SECONDS}`,
    private: "private, no-store",
    signedLink: `private, max-age=${options.signedLinkMaxAgeSeconds}`,
  };
}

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

/** Successful answers; redirects only for `signedLink`, whose redirect is the answer. */
function isCacheable(policy: RouteCachePolicy, statusCode: number): boolean {
  return statusCode === 200 || (policy === "signedLink" && REDIRECT_STATUS_CODES.has(statusCode));
}

/**
 * Sets `Cache-Control` on successful GET answers under the API prefix and answers repeated
 * requests for an unchanged answer with 304. Errors and other methods keep what they have; a route
 * that set its own header keeps it.
 */
export function registerHttpCache(app: FastifyInstance, options: HttpCacheOptions): void {
  const cacheControl = cacheControlOf(options);

  app.addHook("onSend", async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    if (request.method !== "GET" || !request.url.startsWith(options.prefix)) {
      return payload;
    }

    const policy = policyOf(request);

    if (!isCacheable(policy, reply.statusCode) || reply.hasHeader("cache-control")) {
      return payload;
    }

    reply.header("cache-control", cacheControl[policy]);

    // Only complete bodies get a tag (streams and redirects don't); stored nowhere, nothing to check.
    if (!TAGGED_POLICIES.has(policy) || !(typeof payload === "string" || Buffer.isBuffer(payload))) {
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
