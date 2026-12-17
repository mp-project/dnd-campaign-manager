<script setup lang="ts">
/**
 * A campaign on the dashboard, as in the clickdummy. The whole card opens the campaign (the name is
 * the link, stretched over the card). Laid out by the width of the dashboard's column (an
 * `@container` around the grid): from `@xl` a card with a banner on top, role, ruleset and state, the
 * number of members and "Öffnen" at the bottom, all cards of a row equally high; narrower a row with
 * the banner on the left. Campaigns have no picture yet, so the banner shows the wing seal on navy.
 */
import Badge from "@/components/base/Badge.vue";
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
  /** Whether to show the account's role (false under "Von dir erstellt", where every card leads). */
  showRole?: boolean;
}>();
const { t } = useAppI18n();
</script>

<template>
  <article
    class="card relative flex h-full gap-3 p-2 transition-colors hover:border-gold has-[a:focus-visible]:border-gold @xl:flex-col @xl:gap-0 @xl:p-1.5"
  >
    <div
      class="flex h-[88px] w-[112px] shrink-0 items-center justify-center rounded-[6px] bg-navy-900 sm:w-[140px] @xl:h-24 @xl:w-full"
      aria-hidden="true"
    >
      <WingSeal
        :size="44"
        tone="navy"
      />
    </div>
    <div class="flex min-w-0 flex-1 flex-col @xl:px-3 @xl:pt-2.5 @xl:pb-2.5">
      <h3 class="text-[1.125rem] leading-tight break-words">
        <RouterLink
          :to="campaignHomePath(campaign)"
          class="name-link after:absolute after:inset-0 hover:underline"
        >
          {{ campaign.name }}
        </RouterLink>
      </h3>
      <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
        <RoleBadge
          v-if="campaign.role && showRole"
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
      <div class="mt-auto flex items-center justify-between gap-2 pt-2 text-[0.9375rem] text-ink-2 @xl:pt-3">
        <span
          v-if="campaign.memberCount !== undefined"
          class="num inline-flex items-center gap-1.5"
        ><Icon
          name="ui-users"
          :size="16"
        />{{ t("campaigns.card.members", campaign.memberCount, { count: campaign.memberCount }) }}</span>
        <!-- The card itself is the link; "Öffnen" only says so. -->
        <span
          class="ml-auto inline-flex items-center gap-1 font-semibold text-brand"
          aria-hidden="true"
        >
          {{ t("campaigns.card.open") }}<Icon
            name="ui-chevron-right"
            :size="16"
          />
        </span>
      </div>
    </div>
  </article>
</template>
