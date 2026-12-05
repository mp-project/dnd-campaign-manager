import { z } from "zod";

import {
  DEFAULT_PLAN,
  type EntitlementKey,
  type EntitlementUsage,
  ENTITLEMENTS,
  entitlementsOf,
  type Plan,
  PLANS,
} from "#core/entitlements/index";
import {
  SUBSCRIPTION_SOURCES,
  type SubscriptionRow,
} from "#src/modules/subscriptions/domain/entities/SubscriptionsTable";

const ENTITLEMENT_KEYS = Object.keys(ENTITLEMENTS) as [EntitlementKey, ...EntitlementKey[]];

const planDto = z.enum(PLANS);
const entitlementKeyDto = z.enum(ENTITLEMENT_KEYS);
const amountDto = z.number().int().nonnegative();

const CampaignUsageSchema = z.strictObject({
  campaignId: z.uuid(),
  name: z.string(),
  archived: z.boolean(),
  used: amountDto,
});

const EntitlementSchema = z.strictObject({
  key: entitlementKeyDto,
  unit: z.enum(["bytes", "count"]),
  /** What the own plan allows; 0 means not allowed. */
  value: amountDto,
  /** In all, when the entitlement counts per account; null otherwise or without a usage. */
  used: amountDto.nullable(),
  /** Per own campaign, when the entitlement counts per campaign; null otherwise. */
  campaigns: z.array(CampaignUsageSchema).nullable(),
});

/**
 * The own plan, what it allows and how much of it is used, and every plan's values for comparison.
 * Only for the account itself: nobody else (not even fellow players) learns another's plan.
 */
export const ResponseMySubscriptionSchema = z.strictObject({
  plan: planDto,
  /** Null for the default plan, which needs no source. */
  source: z.enum(SUBSCRIPTION_SOURCES).nullable(),
  /** Null: runs until changed (and always for the default plan). */
  expiresAt: z.iso.datetime().nullable(),
  entitlements: z.array(EntitlementSchema),
  plans: z.array(
    z.strictObject({
      plan: planDto,
      values: z.array(z.strictObject({ key: entitlementKeyDto, value: amountDto })),
    }),
  ),
});

type ResponseMySubscriptionDto = z.infer<typeof ResponseMySubscriptionSchema>;

export function toMySubscriptionResponse(
  subscription: SubscriptionRow | null,
  usage: Partial<Record<EntitlementKey, EntitlementUsage>>,
): ResponseMySubscriptionDto {
  const plan: Plan = subscription?.plan ?? DEFAULT_PLAN;
  const values = entitlementsOf(plan);

  return {
    plan,
    source: subscription?.source ?? null,
    expiresAt: subscription?.expiresAt?.toISOString() ?? null,
    entitlements: ENTITLEMENT_KEYS.map((key) => {
      const used = usage[key];

      return {
        key,
        unit: ENTITLEMENTS[key].unit,
        value: values[key],
        used: used && "used" in used ? used.used : null,
        campaigns: used && "campaigns" in used ? used.campaigns : null,
      };
    }),
    plans: PLANS.map((each) => {
      const eachValues = entitlementsOf(each);

      return { plan: each, values: ENTITLEMENT_KEYS.map((key) => ({ key, value: eachValues[key] })) };
    }),
  };
}

export type { ResponseMySubscriptionDto };
