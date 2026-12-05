import { api, type ApiData, unwrap } from "@/core/api/client";

/** The own plan, its values, the own usage and every plan to compare (`GET /me/subscription`). */
export type MySubscription = ApiData<"getMySubscription">;
export type Entitlement = MySubscription["entitlements"][number];
export type EntitlementKey = Entitlement["key"];
export type Plan = MySubscription["plan"];

export function getMySubscription() {
  return unwrap(api.GET("/api/v1/me/subscription"));
}
