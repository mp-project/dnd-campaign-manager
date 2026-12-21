<script setup lang="ts">
/**
 * Desktop top bar (76 px). In a campaign: switcher, ruleset, role (skeleton chips while they load;
 * in the library only what it is, since its content names its own rulesets);
 * on account pages the area.
 * Modules add their parts before the account menu (`FrontendModule.shell.header`: letters).
 */
import { computed } from "vue";
import { useRoute } from "vue-router";

import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import { campaignHomePath, roleMessageKey, useMyCampaigns, useRuleset } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useNavigation } from "@/core/navigation/navigation";
import SeasonalDecor from "@/core/seasonal/SeasonalDecor.vue";

import ConnectionStatus from "./ConnectionStatus.vue";
import ShellParts from "./ShellParts.vue";
import UserMenu from "./UserMenu.vue";

const { t } = useAppI18n();
const nav = useNavigation();
const route = useRoute();
const campaigns = useMyCampaigns();
const campaign = nav.campaign;
const inCampaign = computed(() => route.meta.area === "campaign");
const ruleset = useRuleset(() => campaign.value?.rulesetId);

const campaignItems = computed<DropdownItem[]>(() => [
  { heading: t("common.shell.switchCampaign") },
  ...(campaigns.data.value?.data ?? []).map((entry) => ({
    label: entry.name,
    icon: "nav-kampagne" as const,
    to: campaignHomePath(entry),
    active: entry.id === campaign.value?.id,
  })),
  { divider: true },
  { label: t("common.shell.allCampaigns"), icon: "nav-dashboard", to: "/dashboard" },
]);
</script>

<template>
  <header class="relative hidden h-19 shrink-0 items-center gap-3 border-b border-navy-line bg-navy-900 px-5 text-parchment md:flex">
    <SeasonalDecor spot="topbar" />
    <template v-if="campaign && inCampaign">
      <DropdownMenu
        :items="campaignItems"
        align="left"
        dark
        class="min-w-0"
      >
        <template #trigger="{ toggle, open }">
          <button
            type="button"
            class="shell-chip w-60 max-w-full"
            :aria-expanded="open"
            :aria-label="`${campaign.name} – ${t('common.shell.switchCampaign')}`"
            @click="toggle"
          >
            <Icon
              name="nav-kampagne"
              :size="22"
              class="text-gold-light"
            /><span class="truncate">{{ campaign.name }}</span><Icon
              name="ui-chevron-down"
              :size="18"
              class="ml-auto"
            />
          </button>
        </template>
      </DropdownMenu>
      <span
        v-if="campaign.kind === 'LIBRARY' && campaign.isOwner"
        class="shell-chip"
      ><Icon
        name="nav-bibliothek"
        :size="22"
        class="text-gold-light"
      />{{ t("common.shell.libraryHint") }}</span>
      <span
        v-else-if="ruleset.data.value && campaign.kind !== 'LIBRARY'"
        class="shell-chip hidden! lg:inline-flex!"
        :title="t('common.shell.ruleset')"
      ><Icon
        name="orig-wuerfel"
        :size="22"
        class="text-gold-light"
      />{{ ruleset.data.value.name }}</span>
      <Skeleton
        v-else-if="ruleset.isPending.value"
        shape="chip"
        tone="navy"
        width="10rem"
      />
      <span
        v-if="campaign.role && campaign.kind !== 'LIBRARY'"
        class="shell-chip hidden! 2xl:inline-flex!"
        :title="t('common.shell.role')"
      ><Icon
        name="orig-krone"
        :size="22"
        class="text-gold-light"
      />{{ t(roleMessageKey(campaign.role)) }}</span>
    </template>
    <div
      v-else-if="inCampaign && nav.campaignLoading.value"
      class="flex items-center gap-3"
      aria-hidden="true"
    >
      <Skeleton
        shape="chip"
        tone="navy"
        width="15rem"
      />
      <Skeleton
        shape="chip"
        tone="navy"
        width="10rem"
      />
      <Skeleton
        shape="chip"
        tone="navy"
        width="8rem"
      />
    </div>
    <span
      v-else
      class="shell-chip"
    ><Icon
      name="nav-dashboard"
      :size="22"
      class="text-gold-light"
    />{{ t("common.nav.account") }}</span>

    <div class="ml-auto flex shrink-0 items-center gap-2">
      <ConnectionStatus />
      <ShellParts place="header" />
      <UserMenu :switch-to="nav.viewSwitch.value" />
    </div>
  </header>
</template>
