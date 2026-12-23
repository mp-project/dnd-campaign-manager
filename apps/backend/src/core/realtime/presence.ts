import { warnFallback } from "#core/log/warnFallback";
import type { Redis } from "#core/redis/client";

/**
 * Who has the app open: one sorted set in Redis, account id → when a gateway last saw one of its
 * sockets (ms). Gateways note their accounts on connecting and then every `PRESENCE_BEAT_MS`, so an
 * account counts as online while a mark is younger than `PRESENCE_ONLINE_MS`; after that the mark
 * is when it was last seen. Nothing is removed on disconnect (another gateway may hold a socket of
 * the account); marks older than `PRESENCE_KEEP_MS` are dropped. Like everything in Redis this is
 * no truth: without Redis nobody is online.
 */
export const PRESENCE_KEY = "realtime:presence";
export const PRESENCE_BEAT_MS = 30_000;
export const PRESENCE_ONLINE_MS = 3 * PRESENCE_BEAT_MS;
const PRESENCE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** Notes the accounts a gateway holds sockets of. */
type PresenceRecorder = {
  /** Marks these accounts as seen now. */
  seen(accountIds: Iterable<string>): Promise<void>;
};

/** When accounts were last seen with the app open. */
export type PresencePort = {
  /** The last mark of each account that has one (younger than 30 days). */
  lastSeen(accountIds: readonly string[]): Promise<Map<string, Date>>;
  /** The accounts online now (at most `limit`, most recently seen first). */
  online(limit: number): Promise<string[]>;
  /** Drops the mark of a deleted account; best effort (a lost mark runs out after 30 days). */
  forget(accountId: string): Promise<void>;
};

/** Whether a mark counts as online at `now`. */
export function isOnline(lastSeen: Date | undefined, now: Date = new Date()): boolean {
  return lastSeen !== undefined && now.getTime() - lastSeen.getTime() < PRESENCE_ONLINE_MS;
}

export function createPresenceRecorder(redis: Redis): PresenceRecorder {
  return {
    async seen(accountIds) {
      const ids = [...new Set(accountIds)];
      if (ids.length === 0) return;

      const now = Date.now();
      await redis
        .multi()
        .zadd(PRESENCE_KEY, ...ids.flatMap((id) => [now, id]))
        .zremrangebyscore(PRESENCE_KEY, "-inf", now - PRESENCE_KEEP_MS)
        // An expiry lets the cluster's Redis (volatile-lru) evict it under pressure: it holds no truth.
        .pexpire(PRESENCE_KEY, PRESENCE_KEEP_MS)
        .exec();
    },
  };
}

export function createPresencePort(redis: Redis | undefined): PresencePort {
  return {
    async lastSeen(accountIds) {
      const seen = new Map<string, Date>();
      if (!redis || accountIds.length === 0 || redis.status !== "ready") return seen;

      let scores: (string | null)[];
      try {
        scores = await redis.zmscore(PRESENCE_KEY, ...accountIds);
      } catch (error) {
        // Presence only informs; a Redis failure shows everybody offline instead of failing the read.
        warnFallback(error, "Presence not readable, accounts shown offline");
        return seen;
      }
      accountIds.forEach((id, index) => {
        const score = scores[index];
        if (score != null) seen.set(id, new Date(Number(score)));
      });

      return seen;
    },
    async online(limit) {
      if (!redis || redis.status !== "ready") return [];

      try {
        return await redis.zrevrangebyscore(PRESENCE_KEY, "+inf", Date.now() - PRESENCE_ONLINE_MS, "LIMIT", 0, limit);
      } catch (error) {
        warnFallback(error, "Presence not readable, nobody shown online");
        return [];
      }
    },
    async forget(accountId) {
      if (!redis || redis.status !== "ready") return;

      try {
        await redis.zrem(PRESENCE_KEY, accountId);
      } catch (error) {
        warnFallback(error, "Presence mark not removed, it runs out after 30 days");
      }
    },
  };
}
