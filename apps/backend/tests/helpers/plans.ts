import type { AppDatabase } from "#core/db/pool";
import { subscriptions } from "#core/db/schema";
import type { Plan } from "#core/entitlements/index";

/**
 * Gives the account a plan, as the operators' script would (without its log and live updates).
 * Tests whose owner has more active campaigns than Free allows use it, so plan limits don't get in
 * the way of what they check.
 */
export async function givePlan(db: AppDatabase, userId: string, plan: Plan): Promise<void> {
  await db.insert(subscriptions).values({ userId, plan, source: "MANUAL", expiresAt: null });
}
