<script setup lang="ts">
/**
 * Mobile top bar (< 768 px): menu, the Questaria logo, account; in a campaign one 44 px row below
 * with the campaign (opens the menu at the campaign switch) and the role. The ruleset is in the
 * menu's campaign card. The whole bar gives way while an editor drawer is open: the page behind is
 * inert then anyway, and the editor needs the room above the keyboard.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import { roleMessageKey } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useHomePath } from "@/core/i18n/localizedRoutes";
import MotionPresence from "@/core/motion/MotionPresence.vue";
import { useNavigation } from "@/core/navigation/navigation";
import { useShellStore } from "@/core/ui/shell";
import SeasonalDecor from "@/core/seasonal/SeasonalDecor.vue";

import ConnectionStatus from "./ConnectionStatus.vue";
import ShellParts from "./ShellParts.vue";
import UserMenu from "./UserMenu.vue";

const { t } = useAppI18n();
const home = useHomePath();
const route = useRoute();
const shell = useShellStore();
const nav = useNavigation();
const campaign = computed(() => (route.meta.area === "campaign" ? nav.campaign.value : null));
/** The Questaria logo for navy: white ring and word mark, red dragon with a gold contour. */
const brandLogo = `${import.meta.env.BASE_URL}assets/brand/questaria-logo-hell.svg`;
</script>

<template>
  <MotionPresence effect="bar">
    <header
      v-if="!shell.editorOpen"
      class="relative shrink-0 bg-navy-900 text-parchment md:hidden"
    >
      <SeasonalDecor spot="topbar" />
      <div class="flex h-14 items-center gap-2 px-2">
        <button
          type="button"
          class="flex size-11 items-center justify-center"
          :aria-label="t('common.shell.openMenu')"
          :aria-expanded="shell.mobileNavOpen"
          @click="shell.openMobileNav()"
        >
          <Icon
            name="aktion-menue"
            :size="26"
          />
        </button>
        <RouterLink
          :to="home"
          class="relative flex items-center gap-2"
          :aria-label="t('common.shell.toHome')"
        >
          <img
            :src="brandLogo"
            alt=""
            width="2227"
            height="682"
            class="h-8 w-auto"
          >
          <SeasonalDecor spot="brand" />
        </RouterLink>
        <div class="ml-auto flex items-center gap-1">
          <ConnectionStatus compact />
          <ShellParts place="header" />
          <UserMenu
            compact
            :switch-to="nav.viewSwitch.value"
          />
        </div>
      </div>
      <div
        v-if="route.meta.area === 'campaign' && !campaign && nav.campaignLoading.value"
        class="px-3 pb-2"
        aria-hidden="true"
      >
        <Skeleton
          shape="chip"
          tone="navy"
          width="100%"
        />
      </div>
      <div
        v-else-if="campaign"
        class="px-3 pb-2"
      >
        <button
          type="button"
          class="shell-chip w-full text-[1rem]"
          :aria-label="`${campaign.name} – ${t('common.shell.switchCampaign')}`"
          @click="shell.openMobileNav('campaigns')"
        >
          <Icon
            name="nav-kampagne"
            :size="20"
            class="shrink-0 text-gold-light"
          /><span class="min-w-0 truncate">{{ campaign.name }}</span><span
            v-if="campaign.role"
            class="ml-auto flex shrink-0 items-center gap-1.5 text-[0.875rem] text-parchment/80"
          ><Icon
            name="orig-krone"
            :size="18"
            class="text-gold-light"
          />{{ t(roleMessageKey(campaign.role)) }}</span><Icon
            name="ui-chevron-down"
            :size="18"
            class="shrink-0"
            :class="!campaign.role && 'ml-auto'"
          />
        </button>
      </div>
    </header>
  </MotionPresence>
</template>
