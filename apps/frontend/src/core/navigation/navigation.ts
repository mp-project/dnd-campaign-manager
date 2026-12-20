import { computed, type InjectionKey, inject, type MaybeRefOrGetter, onScopeDispose, shallowRef, toValue, watchEffect } from "vue";
import { type RouteLocationRaw, useRoute } from "vue-router";

import type { IconName } from "@/components/base/iconNames";
import { useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignFeatures } from "@/core/campaign/campaignFeatures";
import { useEditionI18n } from "@/core/i18n";
import { LIBRARY_KINDS } from "@/core/campaign/library";
import type { MessageKey } from "@/core/i18n/keys";
import type { CampaignNavSection, NavItem, PlayerNavSection } from "@/core/modules";
import { useCan } from "@/core/permissions/useCan";

/**
 * The navigation is built from the entries of the registered modules (`app/modules.ts`); this
 * file only knows the order of sections, the groups and the dividers. Sidebar, mobile panel and
 * bottom bars all read it from here.
 */

/** All entries of all modules; provided once by the app. */
export const NAV_ITEMS: InjectionKey<readonly NavItem[]> = Symbol("navItems");

export type NavLink = { id: string; label: string; icon: IconName; to: RouteLocationRaw };
/** Groups that collapse: the campaign's content sections, and in the player view play and compendium. */
export type NavGroupId = "world" | "adventure" | "compendium" | "game";
export type NavEntry =
  | { kind: "link"; link: NavLink }
  | { kind: "group"; id: NavGroupId; label: string; icon: IconName; links: NavLink[] }
  | { kind: "divider"; id: string };

type CampaignGroupId = Extract<CampaignNavSection, "world" | "adventure" | "compendium">;

const GROUPS: Record<NavGroupId, { label: MessageKey; icon: IconName }> = {
  world: { label: "common.nav.world", icon: "nav-welt" },
  adventure: { label: "common.nav.adventure", icon: "nav-abenteuer" },
  compendium: { label: "common.nav.compendium", icon: "nav-kompendium" },
  game: { label: "common.nav.game", icon: "orig-wuerfel" },
};

const CAMPAIGN_GROUPS: readonly CampaignGroupId[] = ["world", "adventure", "compendium"];

/** The player view's sections in their order, and the group each collapses into (`start` stays open). */
const PLAYER_SECTIONS: readonly { section: PlayerNavSection; group: NavGroupId | null }[] = [
  { section: "start", group: null },
  { section: "play", group: "game" },
  { section: "compendium", group: "compendium" },
];

/** Blocks of the campaign navigation; a divider separates non-empty blocks. */
const CAMPAIGN_BLOCKS: CampaignNavSection[][] = [["start", "world", "adventure", "compendium"], ["play"], ["manage"]];

/** How many module entries fit into the campaign's bottom bar between the overview and the three dots. */
const BOTTOM_SLOTS = 3;

type Translate = (key: MessageKey) => string;
type Visible = (item: NavItem) => boolean;

type CampaignItem = Extract<NavItem, { area: "campaign" }>;
type PlayerItem = Extract<NavItem, { area: "player" }>;

const byOrder = (a: NavItem, b: NavItem) => a.order - b.order;

function link(item: NavItem, t: Translate, segment?: string): NavLink {
  return {
    id: item.id,
    label: t(item.label),
    icon: item.icon,
    to: segment ? { name: item.route, params: { campaign: segment } } : { name: item.route },
  };
}

export function accountLinks(items: readonly NavItem[], visible: Visible, t: Translate): NavLink[] {
  return items
    .filter((item) => item.area === "account" && visible(item))
    .sort(byOrder)
    .map((item) => link(item, t));
}

function campaignItems(items: readonly NavItem[], visible: Visible, section: CampaignNavSection): CampaignItem[] {
  return items
    .filter((item): item is CampaignItem => item.area === "campaign" && item.section === section && visible(item))
    .sort(byOrder);
}

export function campaignEntries(items: readonly NavItem[], visible: Visible, t: Translate, segment: string): NavEntry[] {
  const blocks = CAMPAIGN_BLOCKS.map((sections) =>
    sections.flatMap((section): NavEntry[] => {
      const links = campaignItems(items, visible, section).map((item) => link(item, t, segment));
      if (links.length === 0) return [];
      if ((CAMPAIGN_GROUPS as readonly string[]).includes(section)) {
        const group = GROUPS[section as CampaignGroupId];
        return [{ kind: "group", id: section as CampaignGroupId, label: t(group.label), icon: group.icon, links }];
      }
      return links.map((navLink) => ({ kind: "link", link: navLink }));
    }),
  ).filter((block) => block.length > 0);

  return blocks.flatMap((block, index) => (index === 0 ? block : [{ kind: "divider", id: `divider-${index}` }, ...block]));
}

/** Group of the navigation that holds an entry, to open it when the entry is active. */
export function groupOf(items: readonly NavItem[], id: string | undefined): NavGroupId | null {
  const item = items.find((entry) => entry.id === id);
  if (item?.area === "campaign") return (CAMPAIGN_GROUPS as readonly string[]).includes(item.section) ? (item.section as CampaignGroupId) : null;
  if (item?.area === "player") return PLAYER_SECTIONS.find((entry) => entry.section === item.section)?.group ?? null;
  return null;
}

/**
 * Overview and the entries marked `mobile`; a container without some of them (workbench, library)
 * fills the places with its first content. An entry `instead` of another takes its place while its
 * feature is on (the game table during a session).
 */
export function campaignBottomTargets(
  items: readonly NavItem[],
  visible: Visible,
  t: Translate,
  segment: string,
  isOn: (feature: string) => boolean = () => false,
): NavLink[] {
  const inOrder = CAMPAIGN_BLOCKS.flat().flatMap((section) => campaignItems(items, visible, section));
  const overview = inOrder.filter((item) => item.section === "start").slice(0, 1);
  const marked = inOrder.filter((item) => item.mobile === true).slice(0, BOTTOM_SLOTS);
  const content = inOrder.filter((item) => (CAMPAIGN_GROUPS as readonly string[]).includes(item.section) && !marked.includes(item));
  const chosen = new Set([...marked, ...content.slice(0, BOTTOM_SLOTS - marked.length)]);
  const standIn = (item: CampaignItem) =>
    inOrder.find((other) => typeof other.mobile === "object" && other.mobile.instead === item.id && isOn(other.mobile.during)) ?? item;
  return [...overview, ...inOrder.filter((item) => chosen.has(item)).map(standIn)].map((item) => link(item, t, segment));
}

/**
 * The pages beside the open one, for the bottom bar's fan: those of its section, from the overview
 * the campaign's management, from the player view's top entries also its play group. Without those
 * the bar (`shown`) already has.
 */
export function neighbourLinks(
  items: readonly NavItem[],
  visible: Visible,
  t: Translate,
  segment: string,
  activeId: string | undefined,
  shown: readonly NavLink[],
): NavLink[] {
  const active = items.find((item) => item.id === activeId);
  const left = (item: NavItem) => item.id !== activeId && !shown.some((target) => target.id === item.id);
  if (active?.area === "campaign") {
    return campaignItems(items, visible, active.section === "start" ? "manage" : active.section)
      .filter(left)
      .map((item) => link(item, t, segment));
  }
  if (active?.area !== "player") return [];
  const sections: PlayerNavSection[] = active.section === "start" ? ["start", "play"] : [active.section];
  return items
    .filter((item): item is PlayerItem => item.area === "player" && sections.includes(item.section) && visible(item) && left(item))
    .sort(byPlayerOrder)
    .map((item) => link(item, t, segment));
}

const sectionIndex = (section: PlayerNavSection) => PLAYER_SECTIONS.findIndex((entry) => entry.section === section);
/** Player entries in the order of their sections, then their own. */
const byPlayerOrder = (a: PlayerItem, b: PlayerItem) => sectionIndex(a.section) - sectionIndex(b.section) || a.order - b.order;

/** The player view's entries: those of `start` at the top, then one collapsing group per other section. */
export function playerEntries(items: readonly NavItem[], visible: Visible, t: Translate, segment: string): NavEntry[] {
  const shown = items.filter((item): item is PlayerItem => item.area === "player" && visible(item));
  return PLAYER_SECTIONS.flatMap(({ section, group }): NavEntry[] => {
    const links = shown
      .filter((item) => item.section === section)
      .sort(byOrder)
      .map((item) => link(item, t, segment));
    if (links.length === 0) return [];
    if (!group) return links.map((navLink) => ({ kind: "link", link: navLink }));
    return [{ kind: "group", id: group, label: t(GROUPS[group].label), icon: GROUPS[group].icon, links }];
  });
}

/** Player entries with a short label, for the bottom bar (at most four beside the three dots), in the order of their sections. */
export function playerBottomTargets(items: readonly NavItem[], visible: Visible, t: Translate, segment: string): NavLink[] {
  return items
    .filter((item): item is PlayerItem & { mobileLabel: MessageKey } => item.area === "player" && !!item.mobileLabel && visible(item))
    .sort(byPlayerOrder)
    .slice(0, 4)
    .map((item) => ({ ...link(item, t, segment), label: t(item.mobileLabel) }));
}

/** The entry a page named for itself (`useActiveNavEntry`), with the page that named it. */
const named = shallowRef<{ owner: symbol; id: string } | null>(null);

/**
 * For a page whose entry depends on what it shows rather than on its route (a character's sheet:
 * "Mein Charakter" for one's own, "Gruppe" for another's): names the entry while the page is
 * shown; null leaves it to the route's `meta.nav`. The page going away gives it back, also when
 * the next page already named its own.
 */
export function useActiveNavEntry(id: MaybeRefOrGetter<string | null>): void {
  const owner = Symbol("navEntry");
  watchEffect(() => {
    const value = toValue(id);
    if (value) named.value = { owner, id: value };
    else if (named.value?.owner === owner) named.value = null;
  });
  onScopeDispose(() => {
    if (named.value?.owner === owner) named.value = null;
  });
}

/**
 * The navigation for the current page. `campaignMode` says which campaign navigation applies:
 * the player view in its own area and for players everywhere, the full one otherwise.
 */
/** What a ruleset's workbench holds: its rule content (the compendium) and monsters, which form the base package. */
const WORKBENCH_ENTRIES: ReadonlySet<string> = new Set(["campaign-overview", "campaign-monsters", "campaign-settings"]);

function inWorkbench(item: NavItem): boolean {
  return ("section" in item && item.section === "compendium") || WORKBENCH_ENTRIES.has(item.id);
}

/**
 * What an official campaign or the official library (kept by administrators, without players)
 * holds: its content (start, world, adventure, compendium) and the settings, nothing of playing or sharing.
 */
function inOfficialContainer(item: NavItem): boolean {
  return item.id === "campaign-settings" || ("section" in item && item.section !== "play" && item.section !== "manage");
}

/** What an account's library holds so far: the kinds of content written there. */
const LIBRARY_ENTRIES: ReadonlySet<string> = new Set(LIBRARY_KINDS.map((kind) => kind.nav));

/** Campaign entries a container shows: workbenches, official containers and the own library hold only some. */
function shownIn(campaign: { kind?: string; isOwner?: boolean } | null | undefined, item: NavItem): boolean {
  if (item.area !== "campaign" && item.area !== "player") return true;
  const kind = campaign?.kind;
  if (kind === "WORKBENCH") return item.area !== "campaign" || inWorkbench(item);
  if (kind === "OFFICIAL" || (kind === "LIBRARY" && campaign?.isOwner === false)) return item.area === "campaign" && inOfficialContainer(item);
  if (kind === "LIBRARY") return item.area === "campaign" && LIBRARY_ENTRIES.has(item.id);
  return true;
}

/** The section of the entry with this id (campaign or player entries; account entries have none). */
function sectionOf(items: readonly NavItem[], id: string | undefined): string | null {
  const item = items.find((entry) => entry.id === id);
  return item && (item.area === "campaign" || item.area === "player") ? item.section : null;
}

export function useNavigation() {
  const items = inject(NAV_ITEMS, []);
  const route = useRoute();
  // Labels in the wording of the campaign's rule edition (2014 "Volk").
  const edition = useCampaignEdition();
  const { t } = useEditionI18n(() => edition.value);
  const { canGlobally, canInCampaign } = useCan();
  const { campaign, segment, role, loading: campaignLoading } = useCurrentCampaign();
  // Account entries count with the account's permissions, campaign entries with the campaign's they lead to.
  const features = useCampaignFeatures();
  const visible: Visible = (item) =>
    (!item.permission || (item.area === "account" ? canGlobally(item.permission) : canInCampaign(item.permission))) &&
    (!item.feature || features.isOn(item.feature)) &&
    shownIn(campaign.value, item);

  const campaignMode = computed<"campaign" | "player">(() =>
    route.meta.area === "player" || (route.meta.area !== "campaign" && role.value === "PLAYER") ? "player" : "campaign",
  );

  const activeId = computed(() => named.value?.id ?? route.meta.nav);
  const campaignBottom = computed(() => (segment.value ? campaignBottomTargets(items, visible, t, segment.value, features.isOn) : []));
  const playerBottom = computed(() => (segment.value ? playerBottomTargets(items, visible, t, segment.value) : []));

  return {
    campaign,
    campaignLoading,
    segment,
    campaignMode,
    activeId,
    activeGroup: computed(() => groupOf(items, activeId.value)),
    /** The section of the open page's entry (null outside campaigns), e.g. for the navigation's vignette. */
    activeSection: computed(() => sectionOf(items, activeId.value)),
    account: computed(() => accountLinks(items, visible, t)),
    campaignEntries: computed(() => (segment.value ? campaignEntries(items, visible, t, segment.value) : [])),
    playerEntries: computed(() => (segment.value ? playerEntries(items, visible, t, segment.value) : [])),
    campaignBottom,
    playerBottom,
    neighbours: computed(() =>
      segment.value
        ? neighbourLinks(items, visible, t, segment.value, activeId.value, campaignMode.value === "player" ? playerBottom.value : campaignBottom.value)
        : [],
    ),
    /** Game master, editors and administrators switch between the campaign area and the player view. */
    viewSwitch: computed(() => {
      if (!segment.value || role.value === "PLAYER" || (campaign.value?.kind && campaign.value.kind !== "CAMPAIGN")) return null;
      const base = `/k/${segment.value}`;
      if (route.meta.area === "campaign") return { label: t("common.shell.playerView"), to: `${base}/spiel` };
      if (route.meta.area === "player") return { label: t("common.shell.campaignView"), to: base };
      return null;
    }),
  };
}
