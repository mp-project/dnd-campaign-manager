<script setup lang="ts">
/** The table rules in the player view: what the table agreed on, readable by every member. */
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import TableRulesDisplay from "../components/TableRulesDisplay.vue";
import { settingsQuery } from "../queries";

const { t } = useAppI18n();
const { campaign, campaignId } = useCurrentCampaign();
const settings = useQuery(computed(() => ({ ...settingsQuery(campaignId.value ?? ""), enabled: !!campaignId.value })));
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("campaign-settings.tableRules.title") },
]);
</script>

<template>
  <PageHeader
    :title="t('campaign-settings.tableRules.title')"
    icon="orig-buch"
    :subtitle="t('campaign-settings.tableRules.playerSubtitle')"
    :breadcrumb="breadcrumb"
  />
  <SkeletonSwitch
    v-if="settings.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton
        no-footer
        textarea
        :fields="3"
      />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else-if="settings.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(settings.error.value)) }}
  </InfoNote>
  <TableRulesDisplay
    v-else-if="settings.data.value"
    :rules="settings.data.value.tableRules"
  />
</template>
