<script setup lang="ts">
/**
 * Why nothing in the open campaign can be changed, shown where the actions to change it are missing
 * (overview, settings, compendium lists, editors): it is archived, still being built from an export,
 * over its owner's plan, or an administrator's support view not unlocked. The
 * owner learns where to act (dashboard, plan page), everybody else only why. Shows nothing while
 * the campaign is writable.
 */
import { computed } from "vue";
import { RouterLink } from "vue-router";

import InfoNote from "@/components/page/InfoNote.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

const { t } = useAppI18n();
const { campaign } = useCurrentCampaign();
const readOnly = computed(() => campaign.value?.readOnly ?? null);
const owner = computed(() => !!campaign.value?.isOwner);
</script>

<template>
  <InfoNote
    v-if="readOnly"
    tone="warn"
    data-testid="campaign-read-only"
  >
    <template v-if="readOnly === 'ARCHIVED'">
      {{ owner ? t("campaigns.readOnly.archivedOwner") : t("campaigns.readOnly.archivedMember") }}
    </template>
    <template v-else-if="readOnly === 'SUPPORT'">
      {{ t("campaigns.readOnly.support") }}
    </template>
    <template v-else-if="readOnly === 'IMPORTING'">
      {{ t("campaigns.readOnly.importing") }}
    </template>
    <template v-else-if="owner">
      {{ t("campaigns.overview.overPlan.owner") }}
      <RouterLink
        :to="{ name: 'account-subscription' }"
        class="font-medium underline underline-offset-4"
        data-track="campaign.overPlan.choose"
      >
        {{ t("campaigns.overview.overPlan.choose") }}
      </RouterLink>
    </template>
    <template v-else>
      {{ t("campaigns.overview.overPlan.member") }}
    </template>
  </InfoNote>
</template>
