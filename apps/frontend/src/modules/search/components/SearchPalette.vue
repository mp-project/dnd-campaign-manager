<script setup lang="ts">
/**
 * The general search of the app, open anywhere in the signed-in areas (button in the top bars,
 * ⌘K / Ctrl+K, "/" outside text fields): pages and actions the viewer may use (navigation entries
 * and the modules' `search` entries), own campaigns by name or member, and the people of shared
 * campaigns. Arrow keys move, Enter opens, Esc closes. Inside a campaign also its content of the
 * kinds the modules name (`content` in `defineFrontendModule`), as the viewer may read it.
 */
import { track } from "@/core/telemetry/analytics";
import { toRefSegment } from "@dnd/contracts";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { type RouteLocationRaw, useRoute, useRouter } from "vue-router";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { meKey } from "@/core/api/queryClient";
import { campaignHomePath, roleMessageKey, useCurrentCampaign, useMyCampaigns } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { type NavLink, useNavigation } from "@/core/navigation/navigation";
import { useCan } from "@/core/permissions/useCan";
import { useCampaignFeatures } from "@/core/campaign/campaignFeatures";
import { kindOfHit, useSearchContentKinds, useSearchEntries } from "@/core/search/entries";
import { foldText, useSettledTerm } from "@/core/search/settledTerm";
import { useSearch } from "@/core/search/useSearch";

import { searchEverywhere } from "../api";
import { useSearchStore } from "../store";

type Group = "pages" | "content" | "campaigns" | "people";
type Item = { key: string; group: Group; icon: IconName; label: string; detail?: string; to: RouteLocationRaw };

const SUGGESTIONS = 8;

const { t } = useAppI18n();
const router = useRouter();
const route = useRoute();
const store = useSearchStore();
const nav = useNavigation();
const { canGlobally, canInCampaign } = useCan();
const features = useCampaignFeatures();
const { campaignId, segment } = useCurrentCampaign();
const myCampaigns = useMyCampaigns();
const entries = useSearchEntries();
const contentKinds = useSearchContentKinds();

const term = ref("");
const active = ref(0);
const settled = useSettledTerm(term);
const serverSearch = computed(() => settled.value.length >= 2);

const results = useQuery(
  computed(() => ({
    queryKey: meKey("search", settled.value),
    queryFn: ({ signal }: { signal: AbortSignal }) => searchEverywhere(settled.value, signal),
    enabled: store.open && serverSearch.value,
    ...cachePolicy("list"),
    placeholderData: keepPreviousData,
  })),
);

/** Every word of the term somewhere in the text, without case and accents. */
function fits(text: string, words: string[]): boolean {
  const folded = foldText(text);
  return words.every((word) => folded.includes(word));
}

const pageItems = computed<Item[]>(() => {
  const area = route.meta.area;
  const links: NavLink[] = [
    ...nav.account.value,
    ...(area === "campaign" ? nav.campaignEntries.value : area === "player" ? nav.playerEntries.value : []).flatMap((entry) =>
      entry.kind === "link" ? [entry.link] : entry.kind === "group" ? entry.links : [],
    ),
  ];
  const fromNav = links.map<Item & { words: string }>((link) => ({
    key: `nav:${link.id}`,
    group: "pages",
    icon: link.icon,
    label: link.label,
    to: link.to,
    words: link.label,
  }));
  const fromModules = entries.flatMap<Item & { words: string }>((entry) => {
    if (entry.area !== "account" && (entry.area !== area || !segment.value)) return [];
    const allowed = !entry.permission || (entry.area === "account" ? canGlobally(entry.permission) : canInCampaign(entry.permission));
    if (!allowed || (entry.feature && !features.isOn(entry.feature))) return [];
    const label = t(entry.label);
    return [
      {
        key: `entry:${entry.id}`,
        group: "pages",
        icon: entry.icon,
        label,
        detail: entry.kind === "action" ? t("search.action") : undefined,
        to: {
          name: entry.route,
          ...(entry.area !== "account" ? { params: { campaign: segment.value } } : {}),
          ...(entry.query ? { query: entry.query } : {}),
        },
        words: `${label} ${entry.keywords ? t(entry.keywords) : ""}`,
      },
    ];
  });
  const all = [...fromNav, ...fromModules];
  const words = foldText(term.value).split(/\s+/).filter(Boolean);
  return words.length ? all.filter((item) => fits(item.words, words)) : all.slice(0, SUGGESTIONS);
});

const campaignItems = computed<Item[]>(() =>
  serverSearch.value
    ? (results.data.value?.campaigns ?? []).map((campaign) => ({
        key: `campaign:${campaign.id}`,
        group: "campaigns",
        icon: "nav-kampagne",
        label: campaign.name,
        detail: campaign.searchMatch?.member
          ? campaign.searchMatch.member.isOwner
            ? t("search.foundGameMaster", { name: campaign.searchMatch.member.displayName })
            : t("search.foundMember", { name: campaign.searchMatch.member.displayName })
          : campaign.role
            ? t(roleMessageKey(campaign.role))
            : undefined,
        to: campaignHomePath(campaign),
      }))
    : [],
);

const peopleItems = computed<Item[]>(() =>
  serverSearch.value
    ? (results.data.value?.people ?? []).map((person) => {
        const shared = person.campaigns[0]!;
        // The viewer's own role decides whether the campaign opens in the player view.
        const mine = myCampaigns.data.value?.data.find((campaign) => campaign.id === shared.id);
        return {
          key: `person:${person.userId}`,
          group: "people",
          icon: "ui-user",
          label: person.displayName,
          detail: t("search.personIn", {
            tag: person.userTag,
            campaigns: person.campaigns.map((campaign) => `${campaign.name} (${t(roleMessageKey(campaign.role))})`).join(", "),
          }),
          to: mine ? campaignHomePath(mine) : `/k/${toRefSegment(shared.id, shared.slug)}`,
        };
      })
    : [],
);

/** The kinds of content the view of the page finds (campaign or player view), with their route. */
const view = computed(() => (route.meta.area === "campaign" || route.meta.area === "player" ? route.meta.area : null));
const kinds = computed(() =>
  view.value ? contentKinds.filter((kind) => kind.routes[view.value!] !== undefined) : [],
);
const content = useSearch({
  campaignId: computed(() => (store.open && segment.value && kinds.value.length ? campaignId.value : null)),
  term,
  types: computed(() => [...new Set(kinds.value.map((kind) => kind.assetType))]),
  limit: SUGGESTIONS,
});
const contentItems = computed<Item[]>(() =>
  content.hits.value.flatMap((hit) => {
    const kind = kindOfHit(kinds.value, hit);
    const name = kind?.routes[view.value!];
    if (!kind || !name) return [];
    return [
      {
        key: `content:${hit.id}`,
        group: "content" as const,
        icon: kind.icon,
        label: hit.name,
        detail: hit.summary ? `${t(kind.label)} · ${hit.summary}` : t(kind.label),
        to: { name, params: { campaign: segment.value ?? "", asset: toRefSegment(hit.id) } },
      },
    ];
  }),
);

const items = computed(() => [...pageItems.value, ...contentItems.value, ...campaignItems.value, ...peopleItems.value]);
const groups = computed(() =>
  (["pages", "content", "campaigns", "people"] as const)
    .map((group) => ({ group, items: items.value.filter((item) => item.group === group) }))
    .filter((entry) => entry.items.length > 0),
);
const indexOf = (item: Item) => items.value.indexOf(item);
const loading = computed(
  () =>
    (serverSearch.value && (settled.value !== term.value.trim() || results.isFetching.value)) ||
    (kinds.value.length > 0 && term.value.trim().length >= 2 && content.pending.value),
);
const empty = computed(() => term.value.trim().length > 0 && !loading.value && items.value.length === 0);

watch(items, () => {
  active.value = Math.min(active.value, Math.max(items.value.length - 1, 0));
});
watch(term, () => {
  active.value = 0;
});
watch(
  () => store.open,
  (open) => {
    if (open) track("search_open");
    else term.value = "";
  },
);

async function choose(item: Item | undefined): Promise<void> {
  if (!item) return;
  track("search_choose", { track_detail: item.group });
  store.open = false;
  await router.push(item.to);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const count = items.value.length;
    if (count) active.value = (active.value + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
  } else if (event.key === "Enter") {
    event.preventDefault();
    void choose(items.value[active.value]);
  }
}

/**
 * ⌘K / Ctrl+K anywhere, "/" where nobody is typing; neither while another dialog or drawer is open
 * (two focus traps would compete) nor while an input method composes a character.
 */
function onShortcut(event: KeyboardEvent): void {
  if (event.isComposing || (!store.open && document.querySelector('[aria-modal="true"]'))) return;
  const target = event.target as HTMLElement | null;
  const typing = !!target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
  if ((event.key === "k" || event.key === "K") && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    store.open = !store.open;
  } else if (event.key === "/" && !typing && !store.open) {
    event.preventDefault();
    store.open = true;
  }
}

onMounted(() => document.addEventListener("keydown", onShortcut));
onBeforeUnmount(() => document.removeEventListener("keydown", onShortcut));

// i18n-dynamic: search.groups.*
const groupLabel = (group: Group) => t(`search.groups.${group}`);
</script>

<template>
  <ModalDialog
    v-model="store.open"
    :title="t('search.title')"
    width="640px"
    full-on-mobile
  >
    <div @keydown="onKeydown">
      <!-- Stays in view while the results scroll beneath it (mobile: the page is as tall as the room above the keyboard). -->
      <div class="sticky -top-5 z-10 -mx-5 bg-parchment px-5 py-2 md:static md:mx-0 md:bg-transparent md:p-0">
        <label
          for="search-palette-input"
          class="sr-only"
        >{{ t("search.label") }}</label>
        <TextInput
          id="search-palette-input"
          v-model="term"
          type="search"
          icon="aktion-suchen"
          :placeholder="t('search.placeholder')"
          role="combobox"
          aria-controls="search-palette-results"
          :aria-expanded="items.length > 0"
          :aria-activedescendant="items[active] ? `search-item-${active}` : undefined"
          autocomplete="off"
        />
      </div>
      <p
        v-if="!term.trim()"
        class="meta mt-3"
      >
        {{ t("search.hint") }}
      </p>
      <div
        id="search-palette-results"
        role="listbox"
        :aria-label="t('search.results')"
        class="mt-3 flex flex-col gap-3"
      >
        <div
          v-for="entry in groups"
          :key="entry.group"
          role="group"
          :aria-labelledby="`search-group-${entry.group}`"
        >
          <h3
            :id="`search-group-${entry.group}`"
            class="eyebrow mb-1 text-ink-3"
          >
            {{ groupLabel(entry.group) }}
          </h3>
          <ul
            role="presentation"
            class="flex flex-col"
          >
            <li
              v-for="item in entry.items"
              :id="`search-item-${indexOf(item)}`"
              :key="item.key"
              role="option"
              :aria-selected="indexOf(item) === active"
              class="flex cursor-pointer items-center gap-3 rounded-control px-2 py-2"
              :class="indexOf(item) === active ? 'bg-primary-soft' : 'hover:bg-parchment-sunk'"
              @mouseenter="active = indexOf(item)"
              @click="choose(item)"
            >
              <Icon
                :name="item.icon"
                :size="20"
                class="shrink-0 text-brand"
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-heading">{{ item.label }}</span>
                <span
                  v-if="item.detail"
                  class="meta block truncate"
                >{{ item.detail }}</span>
              </span>
            </li>
          </ul>
        </div>
      </div>
      <SkeletonSwitch
        v-if="loading"
        class="mt-3"
        loading
      >
        <template #skeleton>
          <ListSkeleton
            :rows="3"
            no-chip
          />
        </template>
      </SkeletonSwitch>
      <p
        v-else-if="empty"
        class="py-4 text-center text-ink-2"
        aria-live="polite"
      >
        {{ t("search.empty") }}
      </p>
    </div>
  </ModalDialog>
</template>
