import { useQuery } from "@tanstack/vue-query";
import { computed, type InjectionKey, type MaybeRefOrGetter, type Ref, ref, toValue, watch } from "vue";

import type { IconName } from "@/components/base/iconNames";
import { api, unwrap } from "@/core/api/client";
import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import { meQuery } from "@/core/auth/session";
import { readRecentMentions, type StoredMention, writeRecentMentions } from "@/core/content/recentMentions";
import { useAppI18n } from "@/core/i18n";
import { kindOfHit, useSearchContentKinds } from "@/core/search/entries";
import { foldText } from "@/core/search/settledTerm";
import { useSearch } from "@/core/search/useSearch";

/** Something to mention: stored as `@[name](type:id)`; `type` is `user` or the asset type in lower case. */
export type MentionItem = {
  id: string;
  type: string;
  name: string;
  /** Kind of content ("Lore", "Mitglied"). */
  detail?: string;
  icon?: IconName;
  summary?: string | null;
  /** Section it belongs to (`members` or a content kind's id). */
  section: string;
};

type MentionSection = { id: string; label: string; icon: IconName };

export type MentionMember = { userId: string; displayName: string; detail?: string };

/** What the mention picker shows and does; one per editor (`useMentionSource`). */
export type MentionSource = {
  term: Ref<string>;
  /** `all` or the id of a section. */
  section: Ref<string>;
  sections: Readonly<Ref<MentionSection[]>>;
  recent: Readonly<Ref<MentionItem[]>>;
  results: Readonly<Ref<MentionItem[]>>;
  searching: Readonly<Ref<boolean>>;
  /** Called by the picker when it shows: nothing is asked for before. */
  open(): void;
  /** Shows a section's hits (`all` for everything). */
  select(section: string): void;
  /** Remembers a picked item for "Zuletzt verwendet". */
  remember(item: MentionItem): void;
};

/** The source of the editor that is being written in; mention chips use it to pick a new target. */
export const MENTION_SOURCE: InjectionKey<MentionSource | null> = Symbol("mentionSource");

const RECENT_MAX = 6;
const MEMBERS_MAX = 8;
const RESULTS_MAX = 20;

/**
 * The mentions a member can make in a campaign, for the picker that opens at `@`: what they used
 * last (this browser), and the sections members and the content kinds of the modules (`content`
 * in `defineFrontendModule`), the one of `prefer` first (a lore entry mentions lore first). Members
 * come from the page's member list, content from the campaign search (only what the viewer reads);
 * hits whose name starts with the letters come first (the search ranks them so).
 */
export function useMentionSource(options: {
  campaignId: MaybeRefOrGetter<string | null>;
  members: MaybeRefOrGetter<readonly MentionMember[]>;
  /** Id of the content kind to put first. */
  prefer?: MaybeRefOrGetter<string | undefined>;
}): MentionSource {
  const { t } = useAppI18n();
  const kinds = useSearchContentKinds();
  const term = ref("");
  const section = ref("all");
  const opened = ref(false);
  // Only reads the profile the app loaded; never asks for it.
  const me = useQuery({ ...meQuery, enabled: false });
  const accountId = computed(() => me.data.value?.id ?? null);
  const stored = ref<StoredMention[]>([]);
  // Picked on this page: shown at once, before the lookup below answers.
  const picked = new Map<string, MentionItem>();

  watch(
    [accountId, () => toValue(options.campaignId)],
    ([account, campaignId]) => (stored.value = readRecentMentions(account, campaignId, RECENT_MAX)),
    { immediate: true },
  );

  const preferred = computed(() => toValue(options.prefer));
  const orderedKinds = computed(() =>
    [...kinds].sort((a, b) => Number(b.id === preferred.value) - Number(a.id === preferred.value)),
  );
  const sections = computed<MentionSection[]>(() => [
    { id: "all", label: t("common.mention.sections.all"), icon: "aktion-suchen" },
    ...orderedKinds.value.map((kind) => ({ id: kind.id, label: t(kind.label), icon: kind.icon })),
    { id: "members", label: t("common.mention.sections.members"), icon: "ui-users" },
  ]);

  const chosenKind = computed(() => kinds.find((kind) => kind.id === section.value));
  const search = useSearch({
    campaignId: computed(() => (!opened.value || section.value === "members" ? null : toValue(options.campaignId))),
    term,
    types: computed(() => (chosenKind.value ? [chosenKind.value.assetType] : [...new Set(kinds.map((kind) => kind.assetType))])),
    facet: computed(() => chosenKind.value?.facet),
    listEmpty: true,
    limit: RESULTS_MAX,
  });

  const fits = (name: string) => {
    const folded = foldText(term.value.trim());
    return !folded || foldText(name).includes(folded);
  };
  const memberItems = computed<MentionItem[]>(() =>
    toValue(options.members)
      .filter((member) => fits(member.displayName))
      // Names that start with the letters first, as the search ranks content.
      .sort((a, b) => {
        const start = (name: string) => Number(foldText(name).startsWith(foldText(term.value.trim())));
        return start(b.displayName) - start(a.displayName);
      })
      .slice(0, MEMBERS_MAX)
      .map((member) => ({
        id: member.userId,
        type: "user",
        name: member.displayName,
        detail: member.detail ?? t("common.mention.member"),
        icon: "ui-user",
        section: "members",
      })),
  );
  const contentItems = computed<MentionItem[]>(() =>
    search.hits.value.flatMap((hit) => {
      const kind = kindOfHit(kinds, hit);
      if (!kind) return [];
      return [
        {
          id: hit.id,
          type: hit.assetType.toLowerCase(),
          name: hit.name,
          detail: t(kind.label),
          icon: kind.icon,
          summary: hit.summary,
          section: kind.id,
        },
      ];
    }),
  );

  const results = computed<MentionItem[]>(() => {
    if (section.value === "members") return memberItems.value;
    if (chosenKind.value) return contentItems.value;
    // Everything: the preferred kind first, then the rest in the search's order, members after.
    const content = [...contentItems.value].sort(
      (a, b) => Number(b.section === preferred.value) - Number(a.section === preferred.value),
    );
    return [...content, ...(term.value.trim() ? memberItems.value : [])];
  });

  const recentContentIds = computed(() => stored.value.filter((entry) => entry.type !== "user").map((entry) => entry.id));
  const lookup = useQuery(
    computed(() => {
      const campaignId = toValue(options.campaignId) ?? "";
      const ids = recentContentIds.value;
      return {
        queryKey: campaignKey(campaignId, "mentions", "recent", ids.join(",")),
        queryFn: () =>
          unwrap(api.POST("/api/v1/campaigns/{campaignId}/assets/lookup", { params: { path: { campaignId } }, body: { ids } })),
        enabled: opened.value && Boolean(campaignId) && ids.length > 0,
        ...cachePolicy("content"),
      };
    }),
  );

  /** A stored reference as the viewer may see it now; null for what they can't (any longer). */
  function resolveRecent(entry: StoredMention): MentionItem | null {
    if (entry.type === "user") {
      const member = toValue(options.members).find((candidate) => candidate.userId === entry.id);
      return member
        ? { id: member.userId, type: "user", name: member.displayName, detail: member.detail ?? t("common.mention.member"), icon: "ui-user", section: "members" }
        : null;
    }
    const asset = lookup.data.value?.items.find((item) => item.id === entry.id);
    if (!asset) return lookup.data.value ? null : (picked.get(entry.id) ?? null);
    const kind = kindOfHit(kinds, asset);
    if (!kind) return null;
    return {
      id: asset.id,
      type: asset.assetType.toLowerCase(),
      name: asset.name,
      detail: t(kind.label),
      icon: kind.icon,
      summary: asset.summary,
      section: kind.id,
    };
  }

  const recent = computed(() =>
    stored.value.flatMap((entry) => resolveRecent(entry) ?? []).filter((item) => fits(item.name)),
  );

  function remember(item: MentionItem): void {
    picked.set(item.id, item);
    stored.value = [{ id: item.id, type: item.type }, ...stored.value.filter((entry) => entry.id !== item.id)].slice(0, RECENT_MAX);
    writeRecentMentions(accountId.value, toValue(options.campaignId), stored.value);
  }

  const select = (id: string) => {
    section.value = id;
  };

  const open = () => {
    opened.value = true;
  };

  return { term, section, sections, recent, results, searching: search.pending, open, select, remember };
}
