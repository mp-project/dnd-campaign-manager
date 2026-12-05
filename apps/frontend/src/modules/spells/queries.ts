import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogSpell, getCatalogSpellLists, getSpell, listCampaignSpells, listSpellCatalog, listSpellListCatalog, type SpellCatalogFilter } from "./api";

const PAGE_SIZE = 50;
/** The filter offers at most this many lists; campaigns have a handful. */
const LIST_OPTIONS = 100;

/** Pages of the catalog, by level and code; the archived ones come from the campaign list. */
export function spellsQuery(campaignId: string, filter: SpellCatalogFilter & { archived?: boolean }) {
  // The archived ones are all the campaign's own; `scope` and `list` only apply to the catalog.
  const { archived, scope, list, ...query } = filter;
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "spells", "list", filter),
    queryFn: ({ pageParam }) => {
      const paging = { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) };
      if (!archived) return listSpellCatalog(campaignId, { ...query, ...(scope ? { scope } : {}), ...(list ? { list } : {}), ...paging });
      return listCampaignSpells(campaignId, { ...query, status: "ARCHIVED", ...paging });
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One spell with its details, in the view the viewer gets. */
export function spellQuery(campaignId: string, spellId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "spells", "detail", spellId),
    queryFn: () => getCatalogSpell(campaignId, spellId),
    ...cachePolicy("content"),
  });
}

/** The lists a spell belongs to, for its dialog. */
export function spellListsOfSpellQuery(campaignId: string, spellId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "spells", "lists-of", spellId),
    queryFn: () => getCatalogSpellLists(campaignId, spellId),
    ...cachePolicy("content"),
  });
}

/** The spell lists of the catalog, for the list filter. */
export function spellListOptionsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "spells", "list-options"),
    queryFn: () => listSpellListCatalog(campaignId, { limit: LIST_OPTIONS }),
    ...cachePolicy("list"),
  });
}

/** One of the campaign's own spells for the editor (drafts and archived ones included). */
export function editableSpellQuery(campaignId: string, spellId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "spells", "editable", spellId),
    queryFn: () => getSpell(campaignId, spellId),
    ...cachePolicy("private"),
  });
}
