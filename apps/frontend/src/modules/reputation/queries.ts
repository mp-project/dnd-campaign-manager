import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getReputationAccount, listRecentReputationEntries, listReputationAccounts } from "./api";

/** Every account of the campaign (game master and editors, only while the campaign keeps a reputation). */
export function reputationAccountsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "reputation", "accounts"),
    queryFn: async () => (await listReputationAccounts(campaignId)).data,
    ...cachePolicy("content"),
  });
}


/** One account with every change, newest first. */
export function reputationAccountQuery(campaignId: string, accountId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "reputation", "account", accountId),
    queryFn: () => getReputationAccount(campaignId, accountId),
    ...cachePolicy("content"),
  });
}

/** The newest changes of the campaign. */
export function recentReputationQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "reputation", "recent"),
    queryFn: async () => (await listRecentReputationEntries(campaignId, 5)).data,
    ...cachePolicy("content"),
  });
}
