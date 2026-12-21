import {
  DEFAULT_PLAN,
  entitlementsOf,
  unlimitedEntitlements,
  type EntitlementKey,
  type Entitlements,
  type Plan,
} from "#core/entitlements/catalog";

export {
  DEFAULT_PLAN,
  ENTITLEMENTS,
  PLANS,
  entitlementsOf,
  type EntitlementKey,
  type Entitlements,
  type Plan,
} from "#core/entitlements/catalog";

/**
 * Where an account's plan comes from. Exactly one module provides it (the subscriptions module);
 * without one every account has the default plan.
 */
type PlanSource = {
  /** Null keeps the default plan. May use its own connection: call it outside of transactions. */
  findPlan(accountId: string): Promise<Plan | null>;
};

/** How much of one campaign an entitlement per campaign uses. */
type CampaignUsage = { campaignId: string; name: string; archived: boolean; used: number };

/** How much of an entitlement the account uses now: in all, or per own campaign. */
export type EntitlementUsage = { used: number } | { campaigns: CampaignUsage[] };

/**
 * What an account may do and how much, from its plan. In a campaign the owner's plan counts, so
 * modules pass the owner's account id; account-wide things (open uploads) pass the actor's.
 * The module that checks an entitlement also tells how much of it an account uses, for the
 * account's own plan page.
 */
export type EntitlementsPort = {
  registerPlanSource(source: PlanSource): void;
  /** Accounts that no plan limits (the system account); asked on every `forAccount`. */
  registerUnlimited(isUnlimited: (accountId: string) => Promise<boolean>): void;
  planOf(accountId: string): Promise<Plan>;
  forAccount(accountId: string): Promise<Entitlements>;
  registerUsage(key: EntitlementKey, usage: (accountId: string) => Promise<EntitlementUsage>): void;
  /** Only entitlements whose module reports a usage. Outside of transactions. */
  usageOf(accountId: string): Promise<Partial<Record<EntitlementKey, EntitlementUsage>>>;
};

export function createEntitlementsPort(): EntitlementsPort {
  let source: PlanSource | null = null;
  let unlimited: (accountId: string) => Promise<boolean> = async () => false;
  const usages = new Map<EntitlementKey, (accountId: string) => Promise<EntitlementUsage>>();

  const planOf = async (accountId: string): Promise<Plan> =>
    (await source?.findPlan(accountId)) ?? DEFAULT_PLAN;

  return {
    registerPlanSource(next) {
      if (source) {
        throw new Error("A plan source is already registered");
      }

      source = next;
    },
    registerUnlimited(isUnlimited) {
      unlimited = isUnlimited;
    },
    planOf,
    forAccount: async (accountId) =>
      (await unlimited(accountId)) ? unlimitedEntitlements() : entitlementsOf(await planOf(accountId)),
    registerUsage(key, usage) {
      if (usages.has(key)) {
        throw new Error(`A usage of '${key}' is already registered`);
      }

      usages.set(key, usage);
    },
    async usageOf(accountId) {
      // One after the other: a request holds one pool connection.
      const result: Partial<Record<EntitlementKey, EntitlementUsage>> = {};

      for (const [key, usage] of usages) {
        result[key] = await usage(accountId);
      }

      return result;
    },
  };
}
