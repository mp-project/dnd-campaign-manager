import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { globalKey } from "@/core/api/queryClient";

import { getOfficialChanges, getOfficialLibrary, listOfficialCampaigns, listOfficialReleases, listOfficialRulesets } from "./api";

export const officialLibraryQuery = queryOptions({
  queryKey: globalKey("official", "library"),
  queryFn: getOfficialLibrary,
  ...cachePolicy("list"),
});

export const officialCampaignsQuery = queryOptions({
  queryKey: globalKey("official", "campaigns"),
  queryFn: listOfficialCampaigns,
  ...cachePolicy("list"),
});

export const officialRulesetsQuery = queryOptions({
  queryKey: globalKey("official", "rulesets"),
  queryFn: listOfficialRulesets,
  ...cachePolicy("list"),
});

export function officialReleasesQuery(rulesetId: string) {
  return queryOptions({
    queryKey: globalKey("official", "releases", rulesetId),
    queryFn: () => listOfficialReleases(rulesetId),
    ...cachePolicy("list"),
  });
}

export function officialChangesQuery(rulesetId: string) {
  return queryOptions({
    queryKey: globalKey("official", "changes", rulesetId),
    queryFn: () => getOfficialChanges(rulesetId),
    ...cachePolicy("live"),
  });
}
