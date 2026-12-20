import type { AppDatabase } from "#core/db/pool";
import { campaigns, subscriptions } from "#core/db/schema";
import { ENTITLEMENTS, type Plan } from "#core/entitlements/index";

/**
 * Gives the account a plan, as the operators' script would (without its log and live updates).
 * Tests whose owner has more active campaigns than Free allows use it, so plan limits don't get in
 * the way of what they check.
 */
export async function givePlan(db: AppDatabase, userId: string, plan: Plan): Promise<void> {
  await db.insert(subscriptions).values({ userId, plan, source: "MANUAL", expiresAt: null });
}

/**
 * Active campaigns so that the account has one place left on Free: older than any the test creates,
 * so they keep theirs after a downgrade. Answers their ids, the oldest first.
 */
export async function fillCampaignsButOne(db: AppDatabase, ownerUserId: string, rulesetId: string): Promise<string[]> {
  const count = ENTITLEMENTS["campaigns.active"].values.FREE - 1;
  const rows = await db
    .insert(campaigns)
    .values(
      Array.from({ length: count }, (_, index) => ({
        ownerUserId,
        rulesetId,
        name: `Filler ${index + 1}`,
        slug: `filler-${index + 1}`,
        status: "ACTIVE" as const,
        createdBy: ownerUserId,
        createdAt: new Date(Date.UTC(2020, 0, index + 1)),
      })),
    )
    .returning({ id: campaigns.id });

  return rows.map((row) => row.id);
}
