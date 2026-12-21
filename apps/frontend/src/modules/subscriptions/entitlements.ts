import type { MessageKey } from "@/core/i18n/keys";

import type { EntitlementKey, Plan } from "./api";

/**
 * Names of the entitlements and plans. Typed by the API's keys, so a new entitlement in the
 * catalog (`#core/entitlements`) fails the typecheck until it has a name here.
 */
export const ENTITLEMENT_LABELS: Record<EntitlementKey, MessageKey> = {
  "campaigns.active": "subscriptions.entitlements.activeCampaigns",
  "media.fileBytes.image": "subscriptions.entitlements.fileImage",
  "media.fileBytes.document": "subscriptions.entitlements.fileDocument",
  "media.fileBytes.audio": "subscriptions.entitlements.fileAudio",
  "media.fileBytes.video": "subscriptions.entitlements.fileVideo",
  "media.fileBytes.text": "subscriptions.entitlements.fileText",
  "media.campaignBytes": "subscriptions.entitlements.campaignBytes",
  "media.accountBytes": "subscriptions.entitlements.accountBytes",
  "media.openUploads": "subscriptions.entitlements.openUploads",
  "marketplace.packages": "subscriptions.entitlements.marketplacePackages",
};

export const PLAN_LABELS: Record<Plan, MessageKey> = {
  FREE: "subscriptions.plans.FREE",
  PLUS: "subscriptions.plans.PLUS",
  PRO: "subscriptions.plans.PRO",
};
