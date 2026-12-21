<script setup lang="ts">
/**
 * The campaign's pending invitations below its members (overview, characters page): whom, in which
 * role, for which character and until when; the link leads to the list where they are taken back.
 * Nothing without the right to read invitations or while none is pending.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import RoleBadge from "@/modules/campaigns/components/RoleBadge.vue";

import { invitationTarget } from "../model";
import { invitationsQuery } from "../queries";

defineProps<{
  /** Classes of the list, so the entries sit like the members above them. */
  listClass?: string;
}>();

const { t } = useAppI18n();
const { date } = useFormat();
const { can } = useCan();
const { campaignId, segment } = useCurrentCampaign();
const invitations = useCampaignQuery(campaignId, invitationsQuery, () => can("campaignInvitations.read"));
const rows = computed(() =>
  can("campaignInvitations.read")
    ? (invitations.data.value?.data ?? []).map((row) => ({ ...row, target: invitationTarget(row) ?? t("campaign-invitations.list.accountGone") }))
    : [],
);
</script>

<template>
  <section
    v-if="rows.length"
    class="mt-4"
    aria-labelledby="pending-invitations"
  >
    <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
      <h3
        id="pending-invitations"
        class="label"
      >
        {{ t("campaign-invitations.pending.title", { count: rows.length }) }}
      </h3>
      <RouterLink
        :to="{ name: 'campaign-invitations', params: { campaign: segment ?? '' } }"
        class="text-[0.875rem] underline"
        data-track="campaign-invitations.pending.manage"
      >
        {{ t("campaign-invitations.pending.manage") }}
      </RouterLink>
    </div>
    <ul :class="listClass ?? 'flex flex-col gap-2'">
      <li
        v-for="row in rows"
        :key="row.id"
        class="flex items-center gap-3 rounded-control border border-dashed border-gold p-2.5"
      >
        <Icon
          :name="row.userTag ? 'ui-user' : 'ui-mail'"
          :size="24"
          class="shrink-0 text-gold"
        />
        <span class="min-w-0 flex-1">
          <span class="block font-semibold wrap-anywhere text-heading">{{ row.target }}</span>
          <span
            v-if="row.characterName"
            class="meta block truncate"
          >{{ t("campaign-invitations.list.character", { name: row.characterName }) }}</span>
          <span class="meta block">{{ t("campaign-invitations.list.until", { date: date(row.expiresAt, "date") }) }}</span>
        </span>
        <RoleBadge :role="row.role" />
      </li>
    </ul>
  </section>
</template>
