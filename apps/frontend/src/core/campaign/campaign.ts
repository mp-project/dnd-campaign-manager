import { parseRefSegment, toRefSegment } from "@dnd/contracts";
import { RULESET_EDITIONS, type RulesetEdition } from "@dnd/i18n";
import { queryOptions, useQuery } from "@tanstack/vue-query";
import { type ComputedRef, computed, ref, watch } from "vue";
import { useRoute } from "vue-router";

import { cachePolicy } from "@/core/api/cachePolicy";
import { api, type ApiData, unwrap } from "@/core/api/client";
import { isApiError } from "@/core/api/errors";
import { campaignKey, globalKey, meKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { LIBRARY_SEGMENT, libraryId } from "@/core/campaign/library";
import { realtimeCampaign } from "@/core/realtime/status";

/**
 * The campaign a page works in. It comes from the URL (`/k/<short id>-<slug>/...`); pages outside
 * a campaign (dashboard, account) keep the last opened one, so the navigation still leads back.
 */

export type Campaign = ApiData<"getCampaignById">;
export type CampaignRole = NonNullable<Campaign["role"]>;

/**
 * How often the open campaign is checked for a changed role or a lost membership while the realtime
 * channel has not joined it (once joined, it reports those changes itself).
 */
const CAMPAIGN_ACCESS_CHECK_MS = 60_000;

/** The campaign with the viewer's role and permissions: role-dependent, so kept briefly. */
export function campaignQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "detail"),
    queryFn: (): Promise<Campaign> => unwrap(api.GET("/api/v1/campaigns/{campaignId}", { params: { path: { campaignId } } })),
    ...cachePolicy("private"),
  });
}

/** The campaigns of the signed-in account (switcher, dashboard). */
export const myCampaignsQuery = queryOptions({
  queryKey: meKey("campaigns"),
  queryFn: () => unwrap(api.GET("/api/v1/campaigns", { params: { query: { limit: 100 } } })),
  ...cachePolicy("list"),
});

export function useMyCampaigns() {
  return useQuery(myCampaignsQuery);
}

/**
 * The account's own library (the official library, kept by administrators, is another
 * account's): it has its fixed address `/bibliothek`.
 */
export function isOwnLibrary(campaign: { kind?: Campaign["kind"]; isOwner?: boolean }): boolean {
  return campaign.kind === "LIBRARY" && campaign.isOwner !== false;
}

/** URL segment of a campaign; only the short id counts, the slug is for people. The own library has its fixed one. */
export function campaignSegment(campaign: Pick<Campaign, "id" | "slug"> & { kind?: Campaign["kind"]; isOwner?: boolean }): string {
  return isOwnLibrary(campaign) ? LIBRARY_SEGMENT : toRefSegment(campaign.id, campaign.slug);
}

/**
 * Players get the player view; game master, editors and administrators the campaign area; a
 * library leads to the library page.
 */
export function campaignHomePath(campaign: Pick<Campaign, "id" | "slug" | "role"> & { kind?: Campaign["kind"]; isOwner?: boolean }): string {
  if (isOwnLibrary(campaign)) return "/bibliothek";
  const base = `/k/${campaignSegment(campaign)}`;
  return campaign.role === "PLAYER" ? `${base}/spiel` : base;
}

const LAST_CAMPAIGN_KEY = "questaria.campaign";

function readLastCampaign(): string | null {
  try {
    return localStorage.getItem(LAST_CAMPAIGN_KEY);
  } catch {
    return null;
  }
}

/** Id of the campaign opened last in this browser; outlives reloads, never leaves the browser. */
export const lastCampaignId = ref<string | null>(readLastCampaign());

export function rememberCampaign(campaignId: string | null): void {
  lastCampaignId.value = campaignId;
  try {
    if (campaignId) localStorage.setItem(LAST_CAMPAIGN_KEY, campaignId);
    else localStorage.removeItem(LAST_CAMPAIGN_KEY);
  } catch {
    // Without storage the campaign is only remembered until the page is reloaded.
  }
}

/** The id in the URL, or null when the route has none or it isn't a valid short id. */
export function campaignIdOfParam(param: unknown): string | null {
  if (param === LIBRARY_SEGMENT) return libraryId.value;
  return typeof param === "string" ? (parseRefSegment(param)?.id ?? null) : null;
}

/** A campaign that is played: not an official workbench or campaign, not a library. */
export function isPlayedCampaign(campaign: Pick<Campaign, "kind">): boolean {
  return campaign.kind !== "WORKBENCH" && campaign.kind !== "OFFICIAL" && campaign.kind !== "LIBRARY";
}

/**
 * The current campaign: the one in the URL, else the one opened last. `inUrl` tells which;
 * a remembered campaign that can't be loaded any more (left, archived, deleted) is forgotten.
 */
export function useCurrentCampaign() {
  const route = useRoute();
  const fromUrl = computed(() => campaignIdOfParam(route.params.campaign));
  const campaignId = computed(() => fromUrl.value ?? lastCampaignId.value);
  const query = useCampaignQuery(campaignId, (id) => ({
    ...campaignQuery(id),
    // Only the campaign a page works in; the remembered one of account pages needs no check.
    // While the realtime channel has joined this campaign, it reports changes instead.
    refetchInterval: fromUrl.value && realtimeCampaign.value !== fromUrl.value ? CAMPAIGN_ACCESS_CHECK_MS : (false as const),
  }));
  // Only lost access (403/404) drops the campaign; a failed refetch (5xx, network) keeps what was
  // loaded, so rights, the read-only flag and forms don't flicker to "no campaign".
  const gone = computed(() => {
    const error = query.error.value;
    return isApiError(error) && (error.status === 403 || error.status === 404);
  });
  const loaded = computed(() => (campaignId.value && !gone.value ? (query.data.value ?? null) : null));
  // An archived campaign, an official workbench or campaign, or a library is only current where its
  // address is open; remembered, it is dropped.
  const onlyInUrl = (current: Campaign | null) => Boolean(current && (current.archivedAt || !isPlayedCampaign(current)));
  const campaign = computed(() => (onlyInUrl(loaded.value) && !fromUrl.value ? null : loaded.value));

  watch(
    loaded,
    (current) => {
      if (onlyInUrl(current) && !fromUrl.value) rememberCampaign(null);
    },
    { immediate: true },
  );

  watch(query.error, (error) => {
    // Only the remembered one: 403/404 mean it is gone for this account (network errors don't).
    if (!fromUrl.value && isApiError(error) && (error.status === 403 || error.status === 404)) {
      rememberCampaign(null);
    }
  });

  return {
    campaignId,
    campaign,
    role: computed<CampaignRole | null>(() => campaign.value?.role ?? null),
    inUrl: computed(() => fromUrl.value !== null),
    /** The campaign is still on its way (the shell shows skeletons in its place). */
    loading: computed(() => campaignId.value !== null && query.isPending.value),
    segment: computed(() => (campaign.value ? campaignSegment(campaign.value) : null)),
  };
}

type Ruleset = ApiData<"getRulesetById">;

/** A ruleset rarely changes; the shell shows the campaign's by name. */
function rulesetQuery(rulesetId: string) {
  return queryOptions({
    queryKey: globalKey("rulesets", rulesetId),
    queryFn: (): Promise<Ruleset> =>
      unwrap(api.GET("/api/v1/ruleset/{rulesetId}", { params: { path: { rulesetId } } })),
    ...cachePolicy("static"),
  });
}

export function useRuleset(rulesetId: () => string | null | undefined) {
  return useQuery(
    computed(() => ({ ...rulesetQuery(rulesetId() ?? ""), enabled: !!rulesetId() })),
  );
}

/**
 * The rule edition whose wording the current campaign uses (`useEditionI18n`): its ruleset's
 * edition year where the glossary knows one, else null (current terms).
 */
export function useCampaignEdition(): ComputedRef<RulesetEdition | null> {
  const { campaign } = useCurrentCampaign();
  const ruleset = useRuleset(() => campaign.value?.rulesetId);
  return computed(() => {
    const year = String(ruleset.data.value?.editionYear ?? "");
    return (RULESET_EDITIONS as readonly string[]).includes(year) ? (year as RulesetEdition) : null;
  });
}

/**
 * Message key of a campaign role ("Spielleitung", "Mitwirkend", "Spieler").
 * i18n-dynamic: common.roles.*
 */
export function roleMessageKey(role: CampaignRole): `common.roles.${CampaignRole}` {
  return `common.roles.${role}`;
}
