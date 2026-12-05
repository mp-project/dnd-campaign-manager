import { DEFAULT_PLAN, entitlementsOf, type Entitlements, type Plan } from "#core/entitlements/catalog";

export {
  ENTITLEMENTS,
  PLANS,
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

/**
 * What an account may do and how much, from its plan. In a campaign the owner's plan counts, so
 * modules pass the owner's account id; account-wide things (open uploads) pass the actor's.
 */
export type EntitlementsPort = {
  registerPlanSource(source: PlanSource): void;
  planOf(accountId: string): Promise<Plan>;
  forAccount(accountId: string): Promise<Entitlements>;
};

export function createEntitlementsPort(): EntitlementsPort {
  let source: PlanSource | null = null;

  const planOf = async (accountId: string): Promise<Plan> =>
    (await source?.findPlan(accountId)) ?? DEFAULT_PLAN;

  return {
    registerPlanSource(next) {
      if (source) {
        throw new Error("A plan source is already registered");
      }

      source = next;
    },
    planOf,
    forAccount: async (accountId) => entitlementsOf(await planOf(accountId)),
  };
}
