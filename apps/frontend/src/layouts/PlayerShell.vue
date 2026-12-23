<script setup lang="ts">
/**
 * The player view of a campaign: the same sidebar as the app with only what players see, a narrow
 * top bar (campaign, ruleset, role, account) and on mobile a bottom bar with the player targets.
 * `#player-dock` holds the character bar (pages teleport it there); it sits above the bottom bar
 * instead of floating over the content. A page with `meta.presentation` fills the window alone.
 */
import { ref } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import AppSidebar from "@/components/layout/AppSidebar.vue";
import BottomNav from "@/components/layout/BottomNav.vue";
import MobileNavPanel from "@/components/layout/MobileNavPanel.vue";
import PageMenuButton from "@/components/layout/PageMenuButton.vue";
import ParchmentFrame from "@/components/layout/ParchmentFrame.vue";
import ConnectionStatus from "@/components/layout/ConnectionStatus.vue";
import ShellParts from "@/components/layout/ShellParts.vue";
import PinnedWindowsHost from "@/app/contentWindows/PinnedWindowsHost.vue";
import { usePinnedContent } from "@/core/content/pinnedContent";
import UserMenu from "@/components/layout/UserMenu.vue";
import { roleMessageKey, useRuleset } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { usePageMotion } from "@/core/motion/usePageMotion";
import { useNavigation } from "@/core/navigation/navigation";
import { useScrollToTopOnNewPage } from "@/core/ui/pageScroll";
import { useShellStore } from "@/core/ui/shell";
import SeasonalDecor from "@/core/seasonal/SeasonalDecor.vue";

const { t } = useAppI18n();
const route = useRoute();
const pins = usePinnedContent();
const shell = useShellStore();
const nav = useNavigation();
const campaign = nav.campaign;
const ruleset = useRuleset(() => campaign.value?.rulesetId);

const scroller = ref<HTMLElement>();
useScrollToTopOnNewPage(scroller);
usePageMotion(() => scroller.value?.querySelector<HTMLElement>(":scope > .parchment-frame"));
</script>

<template>
  <div
    v-if="route.meta.presentation"
    class="relative h-dvh overflow-hidden bg-backdrop"
  >
    <main
      id="main"
      class="scroll-thin-light h-full overflow-y-auto p-1.5 md:p-1"
    >
      <ParchmentFrame class="min-h-full px-4 py-4 md:px-8 md:py-6">
        <RouterView />
      </ParchmentFrame>
    </main>
    <div
      id="overlay-host"
      class="pointer-events-none absolute inset-0 z-45 overflow-hidden *:pointer-events-auto"
    />
  </div>
  <div
    v-else
    class="flex h-dvh overflow-hidden bg-navy-950"
  >
    <AppSidebar :header-height="64" />
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="relative shrink-0 border-b border-navy-line bg-navy-900 text-parchment">
        <SeasonalDecor spot="topbar" />
        <div class="flex h-14 items-center gap-3 px-3 md:h-16 md:px-5">
          <IconButton
            size="md"
            icon="aktion-menue"
            :icon-size="24"
            :label="t('common.shell.openMenu')"
            class="text-parchment md:hidden"
            @click="shell.openMobileNav()"
          />
          <template v-if="campaign">
            <span class="flex min-w-0 items-center gap-2 text-[1rem] md:text-[1.125rem]">
              <Icon
                name="nav-kampagne"
                :size="20"
                class="hidden text-gold-light md:block"
              /><span class="truncate">{{ campaign.name }}</span>
            </span>
            <span
              v-if="ruleset.data.value"
              class="hidden rounded-full border border-gold-light/60 px-3 py-0.5 text-[0.8125rem] text-gold-light lg:inline"
              :title="t('common.shell.ruleset')"
            >{{ ruleset.data.value.name }}</span>
            <span
              v-if="campaign.role"
              class="hidden rounded-full border border-gold-light/60 px-3 py-0.5 text-[0.8125rem] text-gold-light sm:inline"
              :title="t('common.shell.role')"
            >{{ t(roleMessageKey(campaign.role)) }}</span>
          </template>
          <div class="ml-auto flex items-center gap-1">
            <ConnectionStatus compact="mobile" />
            <ShellParts place="header" />
            <UserMenu
              compact
              :switch-to="nav.viewSwitch.value"
            />
          </div>
        </div>
      </header>

      <!-- --pinned-room: room for pinned windows on the right (desktop); the work surface gives way. -->
      <div
        class="relative flex min-h-0 flex-1 flex-col"
        :style="{ '--pinned-room': `${pins.reserved}px` }"
      >
        <main
          id="main"
          ref="scroller"
          class="scroll-thin-light min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-backdrop p-1.5 md:mr-(--pinned-room) md:p-1"
        >
          <ParchmentFrame
            class="min-h-full"
            :class="!route.meta.fullBleed && 'px-4 pt-4 pb-6 md:px-8 md:pt-6 md:pb-8'"
          >
            <RouterView />
          </ParchmentFrame>
        </main>
        <ShellParts place="surface" />
        <!-- Pinned windows: column on the right, edge icons, floating ones; on phones in the fan of the bottom bar. -->
        <PinnedWindowsHost />
        <div
          id="overlay-host"
          class="pointer-events-none absolute inset-0 z-45 overflow-hidden *:pointer-events-auto"
        />
      </div>

      <div
        id="player-dock"
        class="shrink-0 bg-backdrop empty:hidden"
      />

      <MotionPresence effect="bar">
        <BottomNav
          v-if="!shell.editorOpen && nav.playerBottom.value.length > 1"
          :targets="nav.playerBottom.value"
          :active="nav.activeId.value"
          :label="t('common.shell.playerNavigation')"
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
