<script setup lang="ts">
/**
 * Pinned windows (`usePinnedContent`), only on the pages of a campaign. Lies in the shells' work
 * area below the top bar (position: relative); the work surface gives way by `reserved`.
 * Desktop: the column right of the work surface (scrolls when several are docked); floating
 * windows lie above everything. At the very right a narrow edge: on top the button that collapses
 * and expands the whole column, below it the minimized windows (with the column collapsed, the
 * docked ones too) as icons; hovering an icon slides it out to the left with the name behind it.
 * Mobile: one free-standing button bottom right bundles them all; a tap fans them out over a
 * quarter circle (four per page, with a switch for more), starting at the bottom left of the button
 * and fanning up to the right; they move up on every change, so no gaps stay. Names stand outside:
 * above the topmost, else left of the button, shortened so they cover no other icon. A window opens
 * as a sheet from the bottom; "Minimieren" puts it back into the button.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { DOCK_WIDTH, EDGE_WIDTH, MAX_PINNED, type PinnedWindow as Pinned, usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { useToast } from "@/core/ui/toast";

import PinnedSheet from "./PinnedSheet.vue";
import PinnedWindow from "./PinnedWindow.vue";
import { usePinnedKinds } from "./pinnedWindow";

const { t } = useAppI18n();
const route = useRoute();
const toast = useToast();
const pins = usePinnedContent();
const { campaignId } = useCurrentCampaign();

// Pinned windows belong to the campaign of the page; account pages show none.
const pageCampaign = computed(() => (route.meta.area === "campaign" || route.meta.area === "player" ? campaignId.value : null));
watch(pageCampaign, (id) => pins.showCampaign(id ?? null), { immediate: true });

const kinds = usePinnedKinds(() => pins.campaignId, () => pins.windows);
const viewOf = (entry: Pinned) => kinds.kindOf(entry)?.view;
const iconOf = (entry: Pinned) => kinds.kindOf(entry)?.icon ?? "ui-fenster";
const shown = computed(() => pins.windows.filter((entry) => viewOf(entry)));
function missing(entry: Pinned): void {
  toast.show(t("common.unavailable.UNAVAILABLE"), { tone: "danger" });
  pins.unpin(entry.key);
}

// The layout follows the breakpoint `md` (768 px), as the shells do; a listener because the windows change place, not only style.
const narrow = window.matchMedia("(max-width: 767px)");
const mobile = ref(narrow.matches);
const onChange = (event: MediaQueryListEvent) => {
  mobile.value = event.matches;
};
narrow.addEventListener("change", onChange);
onBeforeUnmount(() => narrow.removeEventListener("change", onChange));

// ---------- Mobile: the fan
const PER_PAGE = 4;
const RADIUS = 150;
const fanOpen = ref(false);
const page = ref(0);
const pages = computed(() => Math.max(1, Math.ceil(shown.value.length / PER_PAGE)));
watch(pages, (count) => {
  if (page.value >= count) page.value = count - 1;
});
watch(
  () => shown.value.length,
  (count) => {
    if (!count) fanOpen.value = false;
  },
);
/**
 * Fixed places on the quarter circle: the first at the bottom left of the button (0°), each further
 * one 30° on up to 90°; a few windows so lie together at the bottom instead of across the arc.
 */
const onPage = computed(() =>
  shown.value.slice(page.value * PER_PAGE, (page.value + 1) * PER_PAGE).map((entry, index) => {
    const angle = (Math.PI / 2) * (index / (PER_PAGE - 1));
    return { entry, x: -RADIUS * Math.cos(angle), y: -RADIUS * Math.sin(angle), above: angle > (Math.PI * 5) / 12 };
  }),
);
const sheet = computed(() => shown.value.find((entry) => entry.key === pins.mobileOpen) ?? null);
function choose(entry: Pinned): void {
  fanOpen.value = false;
  pins.mobileOpen = entry.key;
  pins.restore(entry.key);
}
</script>

<template>
  <!-- ===== Desktop ===== -->
  <template v-if="!mobile && shown.length">
    <aside
      v-if="pins.dockOpen"
      :aria-label="t('common.pinned.region')"
      class="scroll-thin-light absolute top-0 bottom-0 z-30 flex flex-col gap-3 overflow-y-auto border-l border-gold-soft bg-parchment-sunk p-3"
      :style="{ width: `${DOCK_WIDTH}px`, right: `${EDGE_WIDTH}px` }"
    >
      <p class="meta">
        {{ t("common.pinned.count", { count: shown.length, max: MAX_PINNED }) }}
      </p>
      <PinnedWindow
        v-for="entry in pins.docked"
        :key="entry.key"
        :campaign-id="pins.campaignId!"
        :window="entry"
        :view="viewOf(entry)!"
        :icon="iconOf(entry)"
        :kind="kinds.labelOf(entry)"
        :name="kinds.nameOf(entry)"
        @missing="missing(entry)"
      />
    </aside>

    <nav
      :aria-label="t('common.pinned.region')"
      class="absolute top-0 right-0 bottom-0 z-40 bg-navy-900"
      :style="{ width: `${EDGE_WIDTH}px` }"
    >
      <div class="flex justify-center pt-2.5 pb-2">
        <button
          type="button"
          class="relative flex size-10 items-center justify-center rounded-control border border-gold text-gold-light hover:bg-navy-800 disabled:opacity-60"
          :aria-expanded="pins.dockOpen"
          :aria-label="pins.dockOpen ? t('common.pinned.collapse') : t('common.pinned.expand')"
          :title="pins.dockOpen ? t('common.pinned.collapse') : t('common.pinned.expand')"
          :disabled="!pins.docked.length"
          data-track="pinned.column.toggle"
          @click="pins.collapsed = !pins.collapsed"
        >
          <Icon
            name="ui-fenster"
            :size="20"
          />
          <span class="absolute -top-1.5 -right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] text-parchment-card">{{ shown.length }}</span>
        </button>
      </div>
      <ul class="absolute top-16 right-0 flex flex-col items-end gap-2">
        <li
          v-for="entry in pins.atEdge"
          :key="entry.key"
        >
          <button
            type="button"
            class="edge-icon flex h-11 items-center gap-2.5 overflow-hidden rounded-l-control border border-r-0 border-gold bg-navy-800 pr-3 pl-3.75 text-parchment-card"
            :aria-label="t('common.pinned.open', { name: kinds.nameOf(entry) })"
            data-track="pinned.edge.open"
            @click="pins.restore(entry.key)"
          >
            <Icon
              :name="iconOf(entry)"
              :size="20"
              class="shrink-0 text-gold-light"
            />
            <span class="edge-name truncate text-[0.875rem] whitespace-nowrap">{{ kinds.nameOf(entry) }}</span>
          </button>
        </li>
      </ul>
    </nav>

    <Teleport to="body">
      <PinnedWindow
        v-for="entry in pins.floating"
        :key="entry.key"
        :campaign-id="pins.campaignId!"
        :window="entry"
        :view="viewOf(entry)!"
        :icon="iconOf(entry)"
        :kind="kinds.labelOf(entry)"
        :name="kinds.nameOf(entry)"
        @missing="missing(entry)"
      />
    </Teleport>
  </template>

  <!-- ===== Mobile ===== -->
  <Teleport
    v-else-if="mobile && shown.length"
    to="body"
  >
    <MotionPresence effect="backdrop">
      <div
        v-if="fanOpen"
        class="fixed inset-0 z-66 bg-navy-950/45"
        @click="fanOpen = false"
      />
    </MotionPresence>
    <div class="fan fixed right-4 z-67">
      <div class="relative size-14">
        <button
          v-for="{ entry, x, y, above } in onPage"
          :key="entry.key"
          type="button"
          class="fan-button absolute inset-0 flex items-center justify-center rounded-full border-2 border-gold bg-parchment-card text-brand shadow-drawer"
          :style="{ transform: fanOpen ? `translate(${x}px, ${y}px)` : 'none', opacity: fanOpen ? 1 : 0, pointerEvents: fanOpen ? 'auto' : 'none' }"
          :tabindex="fanOpen ? 0 : -1"
          :aria-label="t('common.pinned.open', { name: kinds.nameOf(entry) })"
          data-track="pinned.fan.open"
          @click="choose(entry)"
        >
          <Icon
            :name="iconOf(entry)"
            :size="20"
          />
          <span
            class="fan-name"
            :class="above ? 'fan-name-above' : 'fan-name-left'"
          >{{ kinds.nameOf(entry) }}</span>
        </button>
        <button
          v-if="pages > 1"
          type="button"
          class="fan-button absolute inset-1.5 flex items-center justify-center rounded-full border border-gold bg-navy-800 text-gold-light"
          :style="{ transform: fanOpen ? 'translate(-58px, -58px)' : 'none', opacity: fanOpen ? 1 : 0, pointerEvents: fanOpen ? 'auto' : 'none' }"
          :tabindex="fanOpen ? 0 : -1"
          :aria-label="t('common.pinned.morePage', { page: page + 1, pages })"
          data-track="pinned.fan.page"
          @click="page = (page + 1) % pages"
        >
          <Icon
            name="ui-refresh"
            :size="16"
          />
        </button>
        <button
          type="button"
          class="absolute inset-0 flex items-center justify-center rounded-full border-2 border-gold bg-navy-800 text-gold-light shadow-drawer"
          :aria-label="fanOpen ? t('common.pinned.closeFan') : t('common.pinned.bundle', shown.length)"
          :aria-expanded="fanOpen"
          data-track="pinned.fan.toggle"
          @click="fanOpen = !fanOpen"
        >
          <Icon
            :name="fanOpen ? 'aktion-schliessen' : 'ui-fenster'"
            :size="24"
          />
          <span
            v-if="!fanOpen"
            class="absolute -top-1 -right-1 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-primary px-1 text-[0.75rem] text-parchment-card"
          >{{ shown.length }}</span>
        </button>
      </div>
    </div>

    <MotionPresence effect="sheet">
      <PinnedSheet
        v-if="sheet"
        :key="sheet.key"
        :campaign-id="pins.campaignId!"
        :window="sheet"
        :view="viewOf(sheet)!"
        :icon="iconOf(sheet)"
        :kind="kinds.labelOf(sheet)"
        :name="kinds.nameOf(sheet)"
        @missing="missing(sheet)"
      />
    </MotionPresence>
  </Teleport>
</template>

<style scoped>
/* Edge icon: grows to the left as far as its name needs (at most 280 px); the symbol moves out with
   the left edge, the name stands behind it. */
.edge-icon {
  width: max-content;
  max-width: 52px;
  transition: max-width 180ms ease;
}
.edge-name {
  max-width: 220px;
  opacity: 0;
  transition: opacity 120ms ease;
}
.edge-icon:hover,
.edge-icon:focus-visible {
  max-width: 280px;
}
.edge-icon:hover .edge-name,
.edge-icon:focus-visible .edge-name {
  opacity: 1;
}
/* Above the bottom bar of the campaign shells. */
.fan {
  bottom: calc(5.25rem + env(safe-area-inset-bottom));
}
.fan-button {
  transition:
    transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 160ms ease;
}
.fan-name {
  position: absolute;
  max-width: 118px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 8px;
  border-radius: var(--radius-control);
  background: var(--color-navy-950);
  color: var(--color-parchment-card);
  font-size: 0.78125rem;
  line-height: 1.4;
}
.fan-name-left {
  right: calc(100% + 6px);
  top: 50%;
  transform: translateY(-50%);
}
.fan-name-above {
  bottom: calc(100% + 6px);
  right: 0;
}
:root[data-reduced-motion] .edge-icon,
:root[data-reduced-motion] .fan-button {
  transition: none;
}
</style>
