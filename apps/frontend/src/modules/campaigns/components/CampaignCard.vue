<script setup lang="ts">
/**
 * A campaign on the dashboard, as in the clickdummy. The whole card opens the campaign (the name is
 * the link, stretched over the card). Laid out by the width of the dashboard's column (an
 * `@container` around the grid): from `@xl` a card with the campaign's picture on top (`CampaignPicture`:
 * the wing seal on a colour of its own without one), role, ruleset and state, when it is played next
 * and was played last, the members as avatars and "Öffnen" at the bottom, all cards of a row equally
 * high; narrower a row with the picture on the left.
 */
import Avatar from "@/components/base/Avatar.vue";
import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import type { AvatarTone } from "@/components/base/types";
import { type Campaign, campaignHomePath } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { initialsOf } from "@/core/ui/initials";
import type { MediaLink } from "@/modules/media/api";
import CampaignPicture from "@/modules/media/components/CampaignPicture.vue";
import type { CampaignSessionDates } from "@/modules/sessions/api";

import type { CampaignSearchMatch } from "../api";
import RoleBadge from "./RoleBadge.vue";

const props = defineProps<{
  campaign: Campaign & { memberCount?: number; members?: Array<{ userId: string; displayName: string; isOwner: boolean }> };
  /** The campaign's picture, once ready. */
  picture?: MediaLink | null;
  /** When it is played next and was played last; undefined while unknown (nothing shown). */
  dates?: CampaignSessionDates | null;
  rulesetName?: string;
  /** Why the campaign fits the dashboard's search; shown when it was a member, not the name. */
  match?: CampaignSearchMatch | null;
  /** Whether to show the account's role. */
  showRole?: boolean;
}>();
const { t } = useAppI18n();
const format = useFormat();

const AVATAR_TONES: readonly AvatarTone[] = ["gold", "teal", "blue", "brown", "violet"];
const MEMBERS_SHOWN = 4;
/** Members beyond the avatars shown, counted. */
const moreMembers = () => Math.max(0, (props.campaign.memberCount ?? 0) - Math.min(MEMBERS_SHOWN, props.campaign.members?.length ?? 0));
</script>

<template>
  <article
    class="card relative flex h-full gap-3 p-2 transition-colors hover:border-gold has-[a:focus-visible]:border-gold @xl:flex-col @xl:gap-0 @xl:p-1.5"
  >
    <div class="h-[88px] w-[112px] shrink-0 overflow-hidden rounded-[6px] sm:w-[140px] @xl:h-32 @xl:w-full">
      <CampaignPicture
        :campaign-id="campaign.id"
        :link="picture"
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
      <div
        v-if="dates"
        class="mt-2 flex flex-col gap-0.5 text-[0.9375rem]"
      >
        <p class="flex items-center gap-1.5 text-info">
          <Icon
            name="ui-clock"
            :size="16"
            class="shrink-0 text-ink"
          /><span class="truncate">{{
            dates.nextStartsAt ? t("campaigns.card.nextSession", { date: format.date(dates.nextStartsAt, "dateTime") }) : t("campaigns.card.noSession")
          }}</span>
        </p>
        <p
          v-if="dates.lastPlayedAt"
          class="meta"
        >
          {{ t("campaigns.card.lastPlayed", { when: format.relative(dates.lastPlayedAt) }) }}
        </p>
      </div>
      <div class="mt-auto flex items-center justify-between gap-2 pt-2 text-[0.9375rem] text-ink-2 @xl:pt-3">
        <span
          v-if="campaign.members?.length"
          class="flex items-center"
          :title="t('campaigns.card.members', campaign.memberCount ?? 0, { count: campaign.memberCount ?? 0 })"
        >
          <span class="sr-only">{{ t("campaigns.card.members", campaign.memberCount ?? 0, { count: campaign.memberCount ?? 0 }) }}:
            {{ format.list(campaign.members.map((member) => member.displayName)) }}</span>
          <Avatar
            v-for="(member, index) in campaign.members.slice(0, MEMBERS_SHOWN)"
            :key="member.userId"
            :initials="initialsOf(member.displayName)"
            :tone="member.isOwner ? 'burgundy' : AVATAR_TONES[index % AVATAR_TONES.length]"
            :size="28"
            ring
            class="-ml-1.5 first:ml-0"
            aria-hidden="true"
          />
          <span
            v-if="moreMembers() > 0"
            class="num ml-1.5 text-[0.875rem]"
            aria-hidden="true"
          >+{{ moreMembers() }}</span>
        </span>
        <span
          v-else-if="campaign.memberCount !== undefined"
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
