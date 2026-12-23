<script setup lang="ts">
/**
 * The three dots at the end of the mobile bottom bars: what the open page offers, in a quarter
 * circle. First its sections (tabs) and actions, then the neighbouring pages of the navigation; the
 * pinned windows follow on pages of their own, their number stands at the dots. The whole navigation
 * stays in the menu of the top bar, which a button above the fan opens too.
 */
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";
import { useNavigation } from "@/core/navigation/navigation";
import { type PageOption, usePageOptions } from "@/core/ui/pageOptions";
import { useShellStore } from "@/core/ui/shell";

import { type FanItem, fanPages, type FanTone } from "./quarterFan";
import QuarterFan from "./QuarterFan.vue";

type Entry = FanItem & { option: PageOption };

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const nav = useNavigation();
const shell = useShellStore();
const sections = usePageOptions("section");
const actions = usePageOptions("action");
const pinned = usePageOptions("pinned");

const button = ref<HTMLElement | null>(null);
const open = ref(false);
watch(() => route.path, () => (open.value = false));

const entries = (tone: FanTone, options: PageOption[]): Entry[] =>
  options.map((option) => ({ id: `${tone}-${option.id}`, label: option.label, icon: option.icon, active: option.active, tone, option }));
const pages = computed(() =>
  fanPages(
    [...entries("section", sections.value), ...entries("action", actions.value), ...entries("page", nav.neighbours.value)],
    entries("window", pinned.value),
  ),
);

async function pick(item: FanItem): Promise<void> {
  const { option } = item as Entry;
  if (option.to) await router.push(option.to);
  option.action?.();
}
</script>

<template>
  <button
    v-if="pages.length"
    ref="button"
    type="button"
    class="relative flex h-17 w-full flex-col items-center justify-center gap-1 text-[0.875rem]"
    :class="open && 'text-gold-light'"
    aria-haspopup="dialog"
    :aria-expanded="open"
    data-track="fan.open"
    @click="open = true"
  >
    <span class="relative">
      <Icon
        name="aktion-mehr"
        :size="26"
      />
      <span
        v-if="pinned.length"
        class="absolute -top-1.5 left-4.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] text-parchment-card"
        aria-hidden="true"
      >{{ pinned.length }}</span>
    </span>
    <span class="max-w-full truncate px-1">{{ t("common.nav.more") }}</span>
    <span
      v-if="pinned.length"
      class="sr-only"
    >{{ t("common.pinned.bundle", pinned.length) }}</span>
  </button>
  <QuarterFan
    v-model:open="open"
    :pages="pages"
    :anchor="button"
    :label="t('common.fan.options')"
    :menu-label="t('common.shell.menu')"
    @pick="pick"
    @menu="shell.openMobileNav()"
  />
</template>
