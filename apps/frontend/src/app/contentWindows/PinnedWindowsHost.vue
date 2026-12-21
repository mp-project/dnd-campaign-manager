<script setup lang="ts">
/**
 * Pinned windows (`usePinnedContent`), only on the pages of a campaign. Lies in the shells' work
 * area below the top bar (position: relative); the work surface gives way by `reserved`.
 * Desktop: the column right of the work surface (scrolls when several are docked); floating
 * windows lie above everything. At the very right a narrow edge: on top the button that collapses
 * and expands the whole column, below it the minimized windows (with the column collapsed, the
 * docked ones too) as icons; hovering an icon slides it out to the left with the name behind it.
 * Mobile: they stand in the fan of the bottom bar (`PageMenuButton`); a shell without that bar (the
 * game table) asks for a button of their own bottom right (`own-button`). A window opens as a sheet
 * from the bottom; "Minimieren" puts it back.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { type FanItem, fanPages } from "@/components/layout/quarterFan";
import QuarterFan from "@/components/layout/QuarterFan.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { DOCK_WIDTH, EDGE_WIDTH, MAX_PINNED, type PinnedWindow as Pinned, usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { offerPageOptions } from "@/core/ui/pageOptions";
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
const props = defineProps<{ ownButton?: boolean }>();
const fanOpen = ref(false);
const fanButton = ref<HTMLElement | null>(null);
const fan = computed(() =>
  fanPages(shown.value.map((entry): FanItem => ({ id: entry.key, label: kinds.nameOf(entry), icon: iconOf(entry), tone: "window" }))),
);
offerPageOptions("pinned", () =>
  props.ownButton ? [] : shown.value.map((entry) => ({ id: entry.key, label: kinds.nameOf(entry), icon: iconOf(entry), action: () => choose(entry.key) })),
);
const sheet = computed(() => shown.value.find((entry) => entry.key === pins.mobileOpen) ?? null);
function choose(key: string): void {
  pins.mobileOpen = key;
  pins.restore(key);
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
    <template v-if="ownButton">
      <button
        ref="fanButton"
        type="button"
        class="fan-button fixed right-4 z-60 flex size-14 items-center justify-center rounded-full border-2 border-gold bg-navy-800 text-gold-light shadow-drawer"
        :aria-label="t('common.pinned.bundle', shown.length)"
        :aria-expanded="fanOpen"
        data-track="pinned.fan.toggle"
        @click="fanOpen = true"
      >
        <Icon
          name="ui-fenster"
          :size="24"
        />
        <span class="absolute -top-1 -right-1 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-primary px-1 text-[0.75rem] text-parchment-card">{{ shown.length }}</span>
      </button>
      <QuarterFan
        v-model:open="fanOpen"
        :pages="fan"
        :anchor="fanButton"
        :label="t('common.pinned.region')"
        @pick="(item) => choose(item.id)"
      />
    </template>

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
/* Above the wheel of the game table. */
.fan-button {
  bottom: calc(5.25rem + env(safe-area-inset-bottom));
}
:root[data-reduced-motion] .edge-icon {
  transition: none;
}
</style>
