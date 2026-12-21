<script setup lang="ts">
/**
 * Shell of the account pages and of the campaign area (game master, editors).
 * Desktop: sidebar `--sidebar-width`, top bar 4.75rem, parchment work surface scrolling on its own.
 * Mobile (< 768 px): top bar with the campaign context, content, bottom bar in a campaign; both
 * bars give way while an editor drawer is open.
 * Drawers and mobile editor pages teleport to `#overlay-host` above the work surface.
 */
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import AppSidebar from "@/components/layout/AppSidebar.vue";
import AppTopbar from "@/components/layout/AppTopbar.vue";
import BottomNav from "@/components/layout/BottomNav.vue";
import MobileHeader from "@/components/layout/MobileHeader.vue";
import MobileNavPanel from "@/components/layout/MobileNavPanel.vue";
import PageMenuButton from "@/components/layout/PageMenuButton.vue";
import ParchmentFrame from "@/components/layout/ParchmentFrame.vue";
import ShellParts from "@/components/layout/ShellParts.vue";
import PinnedWindowsHost from "@/app/contentWindows/PinnedWindowsHost.vue";
import { usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { usePageMotion } from "@/core/motion/usePageMotion";
import { useNavigation } from "@/core/navigation/navigation";
import { useScrollToTopOnNewPage } from "@/core/ui/pageScroll";
import { useShellStore } from "@/core/ui/shell";

const { t } = useAppI18n();
const route = useRoute();
const pins = usePinnedContent();
const shell = useShellStore();
const nav = useNavigation();
const inCampaign = computed(() => route.meta.area === "campaign");

const scroller = ref<HTMLElement>();
useScrollToTopOnNewPage(scroller);
usePageMotion(() => scroller.value?.querySelector<HTMLElement>(":scope > .parchment-frame"));
</script>

<template>
  <div class="flex h-dvh overflow-hidden bg-navy-950">
    <AppSidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppTopbar />
      <MobileHeader />
      <!-- --pinned-room: room for pinned windows on the right (desktop); the work surface gives way. -->
      <div
        class="relative min-h-0 flex-1"
        :style="{ '--pinned-room': `${pins.reserved}px` }"
      >
        <main
          id="main"
          ref="scroller"
          class="scroll-thin-light absolute inset-0 overflow-x-hidden overflow-y-auto bg-backdrop p-1.5 md:right-(--pinned-room) md:p-1"
        >
          <ParchmentFrame
            class="min-h-full"
            :class="!route.meta.fullBleed && 'px-4 pt-4 pb-6 md:px-8 md:pt-5 md:pb-8'"
          >
            <RouterView />
          </ParchmentFrame>
        </main>
        <ShellParts place="surface" />
        <!-- Pinned windows: column on the right, edge icons, floating ones; on phones in the fan of the bottom bar. -->
        <PinnedWindowsHost />
        <!-- Drawers and mobile editor pages lie above the work surface and the pinned windows (their edge is z-40). On mobile the top and bottom
             bars give way to an open editor (room above the keyboard). -->
        <div
          id="overlay-host"
          class="pointer-events-none absolute inset-0 z-45 overflow-hidden *:pointer-events-auto"
        />
      </div>
      <MotionPresence effect="bar">
        <BottomNav
          v-if="inCampaign && !shell.editorOpen && nav.campaignBottom.value.length > 0"
          :targets="nav.campaignBottom.value"
          :active="nav.activeId.value"
          :label="t('common.shell.campaignNavigation')"
          seal-first
        >
          <template #more>
            <PageMenuButton />
          </template>
        </BottomNav>
      </MotionPresence>
    </div>
    <MobileNavPanel />
  </div>
</template>
