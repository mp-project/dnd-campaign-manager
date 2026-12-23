<script setup lang="ts">
/**
 * The whole navigation as a side panel on mobile; the menu button opens it, the header's campaign chip at the campaign switch, and a finger
 * pulls it in from the left edge. Focus moves into the panel and back to the trigger; Esc closes it.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

import CloseButton from "@/components/base/CloseButton.vue";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { useFlow } from "@/core/motion/effects";
import SeasonalDecor from "@/core/seasonal/SeasonalDecor.vue";
import { useShellStore } from "@/core/ui/shell";

import AppVersionTag from "./AppVersionTag.vue";
import NavFooter from "./NavFooter.vue";
import ShellNavigation from "./ShellNavigation.vue";

const { t } = useAppI18n();
const shell = useShellStore();
const panel = ref<HTMLElement>();
const backdrop = ref<HTMLElement>();
let trigger: HTMLElement | null = null;

const dragging = useFlow(() => "drag");
/** Pulled to the left, the panel goes; up and down still scrolls. */
function pull(event: PointerEvent): void {
  if (!panel.value) return;
  dragging.value?.drag(event, { panel: panel.value, axis: "x", toward: -1, backdrop: backdrop.value ?? null, onDismiss: shell.closeMobileNav });
}

/** How close to the left edge a finger has to start to pull the panel in. */
const EDGE_PX = 24;

function pullFromEdge(event: PointerEvent): void {
  if (!dragging.value || shell.mobileNavOpen || shell.editorOpen || event.pointerType === "mouse") return;
  if (event.clientX > EDGE_PX || window.innerWidth >= 768 || document.querySelector('[aria-modal="true"]')) return;
  dragging.value.pullIn(event, {
    open: async () => {
      shell.openMobileNav();
      await nextTick();
      return panel.value ?? null;
    },
    backdrop: () => backdrop.value ?? null,
    onCancel: shell.closeMobileNav,
  });
}
onMounted(() => window.addEventListener("pointerdown", pullFromEdge));
onBeforeUnmount(() => window.removeEventListener("pointerdown", pullFromEdge));

watch(
  () => shell.mobileNavOpen,
  async (open) => {
    if (!open) {
      trigger?.focus();
      return;
    }
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    await nextTick();
    if (shell.mobileNavFocus === "campaigns") {
      // The campaign switch is unfolded: start at the open campaign.
      const current = panel.value?.querySelector<HTMLElement>('[data-campaign-switch] [aria-current="true"]');
      if (current) {
        current.focus();
        return;
      }
    }
    panel.value?.querySelector<HTMLElement>("button, a")?.focus();
  },
);
/** The Questaria logo for navy: white ring and word mark, red dragon with a gold contour. */
const brandLogo = `${import.meta.env.BASE_URL}assets/brand/questaria-logo-hell.svg`;
</script>

<template>
  <MotionPresence effect="backdrop">
    <div
      v-if="shell.mobileNavOpen"
      ref="backdrop"
      class="fixed inset-0 z-50 bg-navy-950/60 md:hidden"
      @click="shell.closeMobileNav()"
    />
  </MotionPresence>
  <MotionPresence effect="navPanel">
    <div
      v-if="shell.mobileNavOpen"
      ref="panel"
      role="dialog"
      aria-modal="true"
      :aria-label="t('common.shell.menu')"
      class="fixed inset-y-0 left-0 z-50 flex w-[86%] max-w-90 flex-col bg-navy-950 md:hidden"
      :class="dragging && 'touch-pan-y'"
      @keydown.esc="shell.closeMobileNav()"
      @pointerdown="pull"
      @dragstart.prevent
    >
      <div class="flex h-16 shrink-0 items-center gap-2 border-b border-navy-line px-4 text-parchment">
        <span class="relative">
          <img
            :src="brandLogo"
            :alt="t('common.app.name')"
            width="2227"
            height="682"
            class="block h-9 w-auto"
          >
          <SeasonalDecor spot="brand" />
        </span>
        <CloseButton
          class="ml-auto text-parchment"
          :label="t('common.shell.closeMenu')"
          @click="shell.closeMobileNav()"
        />
      </div>
      <AppVersionTag />
      <div
        class="scroll-thin min-h-0 flex-1 overflow-y-auto py-2"
        :class="dragging && 'touch-pan-y'"
      >
        <ShellNavigation
          campaign-card
          @navigate="shell.closeMobileNav()"
        />
        <NavFooter />
      </div>
    </div>
  </MotionPresence>
</template>
