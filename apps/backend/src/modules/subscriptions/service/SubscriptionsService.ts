import { randomUUID } from "node:crypto";

import type { CacheStore } from "#core/cache/index";
import type { AppDatabase } from "#core/db/pool";
import { DEFAULT_PLAN, type Plan } from "#core/entitlements/index";
import { UnauthenticatedError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { EventBus } from "#core/events/EventBus";
import type { RealtimeBroker } from "#core/realtime/index";
import type { SubscriptionRow } from "#src/modules/subscriptions/domain/entities/SubscriptionsTable";
import type { SubscriptionsRepository } from "#src/modules/subscriptions/domain/repository/SubscriptionsRepository";
import { PLAN_CHANGED_EVENT, type PlanChangedEvent } from "#src/modules/subscriptions/events/PlanChangedEvent";

/** How often the worker looks for plans that ran out (`subscriptions.expiry`). */
export const PLAN_EXPIRY_INTERVAL_MS = 5 * 60 * 1000;
const EXPIRY_BATCH = 100;

/** Short: a plan grants rights, and an invalidation that misses (Redis away) ends with the entry. */
const PLAN_CACHE_TTL_SECONDS = 30;

const cacheKeyOf = (userId: string) => `subscriptions:plan:${userId}`;
const tagOf = (userId: string) => `subscriptions:account:${userId}`;

/**
 * The plan of each account: the one plan source of the entitlements (`#core/entitlements`), cached
 * shortly per account. Set by the operators' script (`npm run subscription:set`).
 */
export class SubscriptionsService {
  constructor(
    public readonly db: AppDatabase,
    public readonly repository: SubscriptionsRepository,
    private readonly cache: CacheStore,
    private readonly realtime: RealtimeBroker,
    private readonly eventBus: EventBus,
  ) {}

  requireUserId(context: RequestContext): string {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    return context.actorId;
  }

  /** For the entitlements: null keeps the default plan. */
  async findPlan(userId: string): Promise<Plan | null> {
    const cached = await this.cache.get<{ plan: Plan | null }>(cacheKeyOf(userId));

    if (cached) {
      return cached.plan;
    }

    const plan = (await this.repository.findActiveByUser(this.db, userId, new Date()))?.plan ?? null;

    await this.cache.set(cacheKeyOf(userId), { plan }, { ttlSeconds: PLAN_CACHE_TTL_SECONDS, tags: [tagOf(userId)] });

    return plan;
  }

  /** The running plan as stored, for the account's own page. */
  async findActive(userId: string): Promise<SubscriptionRow | null> {
    return this.repository.findActiveByUser(this.db, userId, new Date());
  }

  /**
   * Gives the account a plan (the default plan removes it). Takes effect at once in this process
   * and, with Redis, in every other; the account's open pages load their plan again.
   */
  async setPlan(params: { userId: string; plan: Plan; expiresAt: Date | null }): Promise<void> {
    const { userId, plan, expiresAt } = params;
    const before = await this.repository.findActiveByUser(this.db, userId, new Date());

    if (plan === DEFAULT_PLAN) {
      await this.repository.delete(this.db, userId);
    } else {
      await this.repository.updateOrCreate(this.db, { userId, plan, source: "MANUAL", expiresAt });
    }

    await this.announceChange(userId);
    logEvent(LOG_EVENTS.subscription.changed, {
      id: userId,
      plan,
      previous: before?.plan ?? DEFAULT_PLAN,
      expiresAt: plan === DEFAULT_PLAN ? null : (expiresAt?.toISOString() ?? null),
      source: "MANUAL",
    });
  }

  /**
   * A plan that runs out by its date changes nothing in the database, so the worker announces it
   * like a change (`subscriptions.expiry`): campaigns over the limit turn read-only, their
   * invitations close, open pages reload. Each expiry once.
   */
  async announceExpired(now: Date): Promise<void> {
    for (;;) {
      const expired = await this.repository.claimExpired(this.db, now, EXPIRY_BATCH);

      for (const row of expired) {
        await this.announceChange(row.userId);
        logEvent(LOG_EVENTS.subscription.changed, {
          id: row.userId,
          plan: DEFAULT_PLAN,
          previous: row.plan,
          expiresAt: row.expiresAt?.toISOString() ?? null,
          source: "EXPIRED",
        });
      }

      if (expired.length < EXPIRY_BATCH) {
        return;
      }
    }
  }

  private async announceChange(userId: string): Promise<void> {
    await this.cache.invalidateTags(tagOf(userId));
    this.realtime.invalidate({ kind: "user", userId }, { resource: "account", campaignId: null });
    // Live updates only (campaigns that became read-only or writable): best effort, no outbox.
    const event: PlanChangedEvent = {
      id: randomUUID(),
      name: PLAN_CHANGED_EVENT,
      occurredAt: new Date(),
      campaignId: null,
      actorId: null,
      payload: { accountId: userId },
    };
    await this.eventBus.publish([event]);
  }
}
