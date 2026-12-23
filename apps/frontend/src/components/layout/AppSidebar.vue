<script setup lang="ts">
/**
 * Desktop sidebar. Collapses to a column of symbols (76 px at the normal text size, like all sizes here), remembered per browser. `headerHeight`
 * matches the brand area to the shell's top bar (AppShell 76 px, PlayerShell 64 px). With motion the
 * folding plays on the expanded markup first (`compact` follows when it is done), so the toggle can
 * turn it around at any moment.
 */
import { nextTick, ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useHomePath } from "@/core/i18n/localizedRoutes";
import { flowFor, useFlow } from "@/core/motion/effects";
import type { Fold } from "@/core/motion/effects/fold";
import SeasonalDecor from "@/core/seasonal/SeasonalDecor.vue";
import { useShellStore } from "@/core/ui/shell";

import AppVersionTag from "./AppVersionTag.vue";
import BrandMark from "./BrandMark.vue";
import NavFooter from "./NavFooter.vue";
import ShellNavigation from "./ShellNavigation.vue";

withDefaults(defineProps<{ headerHeight?: number }>(), { headerHeight: 76 });
const { t } = useAppI18n();
const home = useHomePath();
/** The dragon Q alone, for the collapsed sidebar. */
const brandIcon = `${import.meta.env.BASE_URL}assets/brand/questaria-q-hell.svg`;
const shell = useShellStore();

const aside = ref<HTMLElement>();
const compact = ref(shell.navCollapsed);
const folding = ref(false);
const flow = useFlow(() => "sidebar");
let running: Fold | null = null;

watch(
  () => shell.navCollapsed,
  async (collapsed) => {
    if (running) return running.turn(collapsed);
    const engine = flowFor("sidebar");
    if (!engine || folding.value || !aside.value || aside.value.offsetWidth === 0) {
      if (!folding.value) compact.value = collapsed;
      return;
    }
    folding.value = true;
    compact.value = false;
    await nextTick();
    running = engine.fold(aside.value, collapsed, async (state) => {
      running = null;
      compact.value = state;
      await nextTick();
      folding.value = false;
      if (shell.navCollapsed !== state) compact.value = shell.navCollapsed;
    });
  },
);
</script>

<template>
  <aside
    ref="aside"
    class="relative hidden shrink-0 flex-col bg-navy-950 md:flex"
    :class="[compact ? 'w-19' : 'w-(--sidebar-width)', !flow && 'transition-[width] duration-200', folding && 'overflow-hidden']"
    :data-folding="folding || undefined"
    :aria-label="t('common.shell.sidebar')"
  >
    <div
      class="flex shrink-0 items-center border-b border-navy-line"
      :style="{ height: `${headerHeight / 16}rem` }"
      :class="compact ? 'justify-center' : 'px-4'"
    >
      <RouterLink
        v-if="compact"
        :to="home"
        class="relative"
        :aria-label="t('common.shell.toHome')"
      >
        <img
          :src="brandIcon"
          alt=""
          width="40"
          height="40"
          class="size-10"
        >
        <SeasonalDecor spot="brand" />
      </RouterLink>
      <BrandMark
        v-else
        :compact="headerHeight < 70"
        seasonal
        class="mt-3"
        data-fold="fade"
      />
      <img
        v-if="folding && !compact"
        :src="brandIcon"
        alt=""
        width="40"
        height="40"
        class="absolute left-4.5 size-10"
        data-fold="symbol"
      >
    </div>
    <AppVersionTag :compact="compact" />
    <div class="scroll-thin min-h-0 flex-1 overflow-x-hidden overflow-y-auto py-3">
      <ShellNavigation :compact="compact" />
    </div>
    <div
      v-if="!compact"
      class="nav-vignette shrink-0 border-t border-navy-line/50"
      data-fold="away"
    >
      <NavFooter />
    </div>
    <button
      type="button"
      class="flex h-11 shrink-0 items-center gap-2 border-t border-navy-line text-[0.875rem] text-parchment/75 hover:bg-navy-800 hover:text-parchment"
      :class="compact ? 'justify-center' : 'px-5'"
      :aria-expanded="!shell.navCollapsed"
      :title="shell.navCollapsed ? t('common.shell.expandNav') : t('common.shell.collapseNav')"
      @click="shell.toggleNavCollapsed()"
    >
      <Icon
        :name="compact ? 'ui-chevron-right' : 'ui-chevron-left'"
        :size="18"
      />
      <span
        v-if="!compact"
        data-fold="fade"
      >{{ t("common.shell.collapse") }}</span>
      <span
        v-else
        class="sr-only"
      >{{ t("common.shell.expandNav") }}</span>
    </button>
  </aside>
</template>
