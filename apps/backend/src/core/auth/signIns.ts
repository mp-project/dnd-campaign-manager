import { createHash } from "node:crypto";

import type { ExternalIdentity, ResolvedActor } from "#core/auth/identity";
import type { CacheStore } from "#core/cache/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";

/** Clerk sessions last at most a week by default; a session seen within that is not new. */
const SEEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Sessions noted by this app, so the parallel first requests of a page give one line. */
const RECENT_LIMIT = 10_000;
const recentByCache = new WeakMap<CacheStore, Set<string>>();

/** Forgets the sessions noted for `cache` in this process (the cache keeps its own entries). */
export function forgetNotedSignIns(cache: CacheStore): void {
  recentByCache.delete(cache);
}

/** The session's id as a short hash: ties a session's lines together without naming it. */
function sessionHash(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex").slice(0, 16);
}

/**
 * Logs `account.signedIn` (and `record`s it) for the first request of a session the API sees. Clerk handles the
 * sign-in itself and only reports it by webhook (which doesn't reach a local machine), so the
 * first request with a new session is where the app learns of it. Sessions are remembered in the
 * cache store (Redis across instances, else per process); without Redis a restarted process
 * reports open sessions once more, and two instances may both report one.
 */
export async function noteSignIn(
  cache: CacheStore,
  identity: ExternalIdentity,
  actor: ResolvedActor,
  record?: (accountId: string, session: string) => Promise<void>,
): Promise<void> {
  const key = `auth:session:${sessionHash(`${identity.externalUserId}:${identity.sessionId}`)}`;
  let recent = recentByCache.get(cache);

  if (!recent) {
    recent = new Set();
    recentByCache.set(cache, recent);
  }

  if (recent.has(key)) return;

  if (recent.size >= RECENT_LIMIT) recent.clear();
  recent.add(key);

  // An unreachable cache misses: the sign-in is logged rather than lost.
  if (await cache.get<boolean>(key)) return;

  await cache.set(key, true, { ttlSeconds: SEEN_TTL_SECONDS });
  const session = sessionHash(identity.sessionId);
  logEvent(LOG_EVENTS.account.signedIn, { id: actor.actorId, session }, { actor: { id: actor.actorId, role: actor.systemRole } });
  await record?.(actor.actorId, session);
}
