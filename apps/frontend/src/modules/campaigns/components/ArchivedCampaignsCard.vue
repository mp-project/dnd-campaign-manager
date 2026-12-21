<script setup lang="ts">
/**
 * The account's archived campaigns at the end of the dashboard, to bring one back. Nothing shows
 * while there is none. Only the game master archives and restores; archived campaigns the account
 * joined show for information. The game master may also delete one for good from here.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { restoreCampaign } from "../api";
import PurgeCampaignDialog from "./PurgeCampaignDialog.vue";
import { archivedCampaignsQuery } from "../queries";

const { t } = useAppI18n();
const { date } = useFormat();
const queryClient = useQueryClient();
const archived = useQuery(archivedCampaignsQuery);
const list = computed(() => archived.data.value?.data ?? []);
const busy = ref<string | null>(null);
const failure = ref("");

/** The archived campaign whose deletion is being confirmed, live from the list (current name). */
const purgingId = ref<string | null>(null);
const purging = computed(() => list.value.find((campaign) => campaign.id === purgingId.value) ?? null);
const confirmPurge = computed({
  get: () => purgingId.value !== null,
  set: (open: boolean) => {
    if (!open) purgingId.value = null;
  },
});

const restoreMutation = useMutation({ mutationFn: (id: string) => restoreCampaign(id) });

async function restore(campaignId: string): Promise<void> {
  busy.value = campaignId;
  failure.value = "";
  try {
    await restoreMutation.mutateAsync(campaignId);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: archivedCampaignsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
    ]);
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = null;
  }
}

// Two roots (the card and its dialog): attributes such as the page's spacing go to the card.
defineOptions({ inheritAttrs: false });
</script>

<template>
  <SectionCard
    v-if="list.length"
    v-bind="$attrs"
    :title="t('campaigns.archived.title', list.length, { count: list.length })"
    icon="orig-truhe"
  >
    <ul class="flex flex-col divide-y divide-line">
      <li
        v-for="campaign in list"
        :key="campaign.id"
        class="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate font-heading text-heading">
            {{ campaign.name }}
          </p>
          <p
            v-if="campaign.archivedAt"
            class="meta"
          >
            {{ t("campaigns.archived.since", { date: date(campaign.archivedAt, "date") }) }}
          </p>
        </div>
        <BaseButton
          v-if="campaign.role === 'OWNER'"
          size="sm"
          icon="ui-refresh"
          :disabled="busy !== null"
          @click="restore(campaign.id)"
        >
          {{ t("campaigns.archived.restore") }}
        </BaseButton>
        <BaseButton
          v-if="campaign.role === 'OWNER'"
          size="sm"
          variant="ghost"
          icon="aktion-loeschen"
          :disabled="busy !== null"
          @click="purgingId = campaign.id"
        >
          {{ t("campaigns.purge.short") }}
        </BaseButton>
      </li>
    </ul>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
      class="mt-3"
    >
      {{ failure }}
    </InfoNote>
  </SectionCard>

  <PurgeCampaignDialog
    v-model="confirmPurge"
    :campaign="purging"
  />
</template>
