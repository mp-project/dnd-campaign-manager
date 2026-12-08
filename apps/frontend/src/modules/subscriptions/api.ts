import { api, type ApiData, unwrap } from "@/core/api/client";

/** The own plan, its values, the own usage and every plan to compare (`GET /me/subscription`). */
export type MySubscription = ApiData<"getMySubscription">;
export type Entitlement = MySubscription["entitlements"][number];
export type EntitlementKey = Entitlement["key"];
export type Plan = MySubscription["plan"];

export function getMySubscription() {
  return unwrap(api.GET("/api/v1/me/subscription"));
}

/** The own active campaigns in the order they stay writable over the plan (`GET /me/writable-campaigns`). */
export function getWritableCampaigns() {
  return unwrap(api.GET("/api/v1/me/writable-campaigns"));
}

/** Keeps these own active campaigns writable (at most the plan's limit). */
export function chooseWritableCampaigns(campaignIds: string[]) {
  return unwrap(api.PUT("/api/v1/me/writable-campaigns", { body: { campaignIds } }));
}
