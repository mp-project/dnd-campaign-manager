import { type Ref, ref } from "vue";

/** Content taken onto the chapter "Zeigen" by searching. */
export type SearchedShowable = { assetId: string; assetType: string; name: string };

const searched = new Map<string, Ref<SearchedShowable[]>>();

/** Content searched for in the chapter "Zeigen" per campaign: kept while the page is open, newest first. */
export function useSearchedShowables(campaignId: string): Ref<SearchedShowable[]> {
  const known = searched.get(campaignId) ?? ref<SearchedShowable[]>([]);
  searched.set(campaignId, known);
  return known;
}
