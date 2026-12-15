<script setup lang="ts">
/**
 * A campaign on the dashboard, as in the clickdummy. Desktop: card with a banner on top, role,
 * ruleset and state, the number of members and "Öffnen" at the bottom, all cards of a row equally
 * high; mobile: a row with the banner on the left. Campaigns have no picture yet, so the banner
 * shows the wing seal on navy.
 */
import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import WingSeal from "@/components/layout/WingSeal.vue";
import { type Campaign, campaignHomePath } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import type { CampaignSearchMatch } from "../api";
import RoleBadge from "./RoleBadge.vue";

defineProps<{
  campaign: Campaign & { memberCount?: number };
  rulesetName?: string;
  /** Why the campaign fits the dashboard's search; shown when it was a member, not the name. */
  match?: CampaignSearchMatch | null;
}>();
const { t } = useAppI18n();
</script>

<template>
  <article class="card flex h-full gap-3 p-2 md:flex-col md:gap-0 md:p-1.5">
    <div
      class="flex h-[88px] w-[112px] shrink-0 items-center justify-center rounded-[6px] bg-navy-900 sm:w-[140px] md:h-[124px] md:w-full"
      aria-hidden="true"
    >
      <WingSeal
        :size="48"
        tone="navy"
      />
    </div>
    <div class="flex min-w-0 flex-1 flex-col md:px-3 md:pt-2.5 md:pb-2">
      <h3 class="name-link text-[1.125rem] leading-tight break-words">
        {{ campaign.name }}
      </h3>
      <div class="mt-1.5 flex flex-wrap items-center gap-1.5 md:gap-2">
        <RoleBadge
          v-if="campaign.role"
          :role="campaign.role"
        />
        <Badge
          v-if="rulesetName"
          tone="outline"
          icon="nav-regelwerk"
        >
          {{ rulesetName }}
        </Badge>
        <StatusBadge
          v-if="campaign.status !== 'ACTIVE'"
          :status="campaign.status"
        />
        <!-- Over the owner's plan (archived campaigns aren't on these cards). -->
        <StatusBadge
          v-if="campaign.readOnly === 'PLAN_LIMIT'"
          status="READ_ONLY"
        />
        <!-- Still being built from an export (how far: the imports above the campaigns). -->
        <StatusBadge
          v-else-if="campaign.readOnly === 'IMPORTING'"
          status="IMPORTING"
        />
        <span
          v-if="campaign.memberCount !== undefined"
          class="num inline-flex items-center gap-1.5 text-[0.875rem] text-ink-2 md:hidden"
        ><Icon
          name="ui-users"
          :size="16"
        />{{ t("campaigns.card.members", campaign.memberCount, { count: campaign.memberCount }) }}</span>
      </div>
      <p
        v-if="match?.member"
        class="meta mt-1.5 flex items-center gap-1.5"
      >
        <Icon
          name="aktion-suchen"
          :size="16"
        />{{
          match.member.isOwner
            ? t("campaigns.dashboard.matchedGameMaster", { name: match.member.displayName })
            : t("campaigns.dashboard.matchedMember", { name: match.member.displayName })
        }}
      </p>
      <p
        v-if="campaign.memberCount !== undefined"
        class="mt-2 hidden items-center gap-2 text-[0.9375rem] text-ink-2 md:mb-3 md:flex"
      >
        <Icon
          name="ui-users"
          :size="18"
        /><span class="num">{{ t("campaigns.card.members", campaign.memberCount, { count: campaign.memberCount }) }}</span>
      </p>
      <BaseButton
        variant="primary"
        icon="aktion-ansehen"
        size="md"
        class="mt-2 self-end md:mt-auto md:w-full md:self-stretch md:pt-0"
        :to="campaignHomePath(campaign)"
        :aria-label="t('campaigns.card.openLabel', { name: campaign.name })"
      >
        {{ t("campaigns.card.open") }}
      </BaseButton>
    </div>
  </article>
</template>
