import { computed, type InjectionKey, type MaybeRefOrGetter, type Ref, ref, toValue, watch } from "vue";

import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";
import { logger } from "@/core/log";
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

export type MentionSection = { id: string; label: string; icon: IconName };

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
const recentKey = (campaignId: string) => `questaria.mentions.recent.${campaignId}`;

function readRecent(campaignId: string | null): MentionItem[] {
  if (!campaignId) return [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(recentKey(campaignId)) ?? "[]");
    return Array.isArray(stored) ? (stored as MentionItem[]).slice(0, RECENT_MAX) : [];
  } catch (error) {
    // A broken entry (another version, a full storage) only loses the list.
    logger.warn("Recent mentions could not be read", { error });
    return [];
  }
}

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
  const recentItems = ref<MentionItem[]>(readRecent(toValue(options.campaignId)));

  watch(
    () => toValue(options.campaignId),
    (campaignId) => (recentItems.value = readRecent(campaignId)),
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
    campaignId: computed(() => (section.value === "members" ? null : toValue(options.campaignId))),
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

  const recent = computed(() => recentItems.value.filter((item) => fits(item.name)));

  function remember(item: MentionItem): void {
    const campaignId = toValue(options.campaignId);
    recentItems.value = [item, ...recentItems.value.filter((entry) => entry.id !== item.id)].slice(0, RECENT_MAX);
    if (!campaignId) return;
    try {
      localStorage.setItem(recentKey(campaignId), JSON.stringify(recentItems.value));
    } catch (error) {
      // Without storage the list lasts for this page only.
      logger.warn("Recent mentions could not be stored", { error });
    }
  }

  const select = (id: string) => {
    section.value = id;
  };

  return { term, section, sections, recent, results, searching: search.pending, select, remember };
}
