import { useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, ref, toValue } from "vue";

import { api, type ApiData, unwrap } from "@/core/api/client";
import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import type { ContentLanguage } from "@/core/content/language";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { type SearchAssetType, useSearch } from "@/core/search/useSearch";

type Lookup = ApiData<"lookupCampaignAssets">;
export type UnavailableReason = Lookup["unavailable"][number]["reason"];
/** Referenced content as the viewer may see it now. */
export type ReferenceState =
  | (Lookup["items"][number] & { available: true })
  | Lookup["unavailable"][number];

const BATCH = 100;

/**
 * Names and availability of referenced content (reference fields of editors), from
 * `POST …/assets/lookup`: what the viewer may read with its name, the rest with the reason they
 * may know. Ids not answered yet are `undefined`.
 */
export function useReferences(campaignId: MaybeRefOrGetter<string | null>, ids: MaybeRefOrGetter<readonly string[]>) {
  const wanted = computed(() => [...new Set(toValue(ids))].sort());
  const query = useQuery(
    computed(() => {
      const campaign = toValue(campaignId) ?? "";
      return {
        queryKey: campaignKey(campaign, "references", wanted.value.join(",")),
        queryFn: async () => {
          const states = new Map<string, ReferenceState>();
          for (let index = 0; index < wanted.value.length; index += BATCH) {
            const answer = await unwrap(
              api.POST("/api/v1/campaigns/{campaignId}/assets/lookup", {
                params: { path: { campaignId: campaign } },
                body: { ids: wanted.value.slice(index, index + BATCH) },
              }),
            );
            for (const item of answer.items) states.set(item.id, { ...item, available: true });
            for (const item of answer.unavailable) states.set(item.id, item);
          }
          return states;
        },
        enabled: Boolean(campaign) && wanted.value.length > 0,
        ...cachePolicy("content"),
      };
    }),
  );

  return {
    get: (id: string): ReferenceState | undefined => query.data.value?.get(id),
    loading: query.isPending,
  };
}

/**
 * References as dialogs show them: `useReferences` plus the one wording for what the viewer can't
 * read (`common.reference.unknown`, hidden and deleted content alike, so nothing is told apart)
 * and how readable content opens (`useContentOpener`). Ids still loading show "…".
 */
export function useContentReferences(campaignId: MaybeRefOrGetter<string | null>, ids: MaybeRefOrGetter<readonly (string | null)[]>) {
  const { t } = useAppI18n();
  const opener = useContentOpener();
  const references = useReferences(campaignId, () => toValue(ids).filter((id): id is string => !!id));

  /** The name, or the one text for what can't be read; `inline` words it for the middle of a sentence. */
  function nameOf(id: string | null, inline = false): string {
    const state = id ? references.get(id) : undefined;
    if (state?.available) return state.name;
    if (id && !state) return "…";
    return inline ? t("common.reference.unknownInline") : t("common.reference.unknown");
  }

  /** Opens readable content over what is open (`useContentOpener`); null where nothing opens. */
  function openerOf(id: string | null): (() => void) | null {
    const state = id ? references.get(id) : undefined;
    if (!state?.available || !opener.canOpen(state)) return null;
    return () => opener.open(state);
  }

  return { ...references, nameOf, inlineNameOf: (id: string | null) => nameOf(id, true), openerOf, warningOf: (id: string | null) => (id ? warningOf(references.get(id)) : null) };
}

/** The warning a reference needs: why it can't be followed, or archived content still readable. */
export function warningOf(state: ReferenceState | undefined): UnavailableReason | null {
  if (!state) return null;
  if (!state.available) return state.reason;
  return state.status === "ARCHIVED" ? "ARCHIVED" : null;
}

/**
 * The search behind a reference field: content of the given types, listed by name before anything
 * is typed, only while `active` (the field's picker shows). `language` leaves out content in another one.
 */
export function useReferenceSearch(
  campaignId: MaybeRefOrGetter<string | null>,
  types: readonly SearchAssetType[],
  active: () => boolean,
  language?: () => ContentLanguage | null,
) {
  const term = ref("");
  const search = useSearch({
    campaignId: () => (active() ? toValue(campaignId) : null),
    term,
    types,
    listEmpty: true,
    ...(language ? { language } : {}),
    limit: 12,
  });
  return { term, hits: search.hits, searching: search.pending };
}
