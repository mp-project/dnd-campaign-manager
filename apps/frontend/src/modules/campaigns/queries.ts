import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { globalKey, meKey } from "@/core/api/queryClient";

import { listArchivedCampaigns, listRulesets } from "./api";

/** Rulesets change rarely; the name of a campaign's ruleset comes from here too. */
export const rulesetsQuery = queryOptions({
  queryKey: globalKey("rulesets", "active"),
  queryFn: listRulesets,
  ...cachePolicy("static"),
});

/** The account's archived campaigns (dashboard, to restore them). */
export const archivedCampaignsQuery = queryOptions({
  queryKey: meKey("campaigns-archived"),
  queryFn: listArchivedCampaigns,
  ...cachePolicy("list"),
});
