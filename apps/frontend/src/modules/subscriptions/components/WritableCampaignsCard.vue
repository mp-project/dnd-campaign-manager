<script setup lang="ts">
/**
 * Only while the account owns more active campaigns than its plan allows: the owner picks which
 * stay writable (at most the limit); the others are read-only until one is archived or the plan
 * grows. Nothing is deleted. The choice is a set with a maximum, so it is saved with a button
 * rather than per checkbox.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { chooseWritableCampaigns } from "../api";
import { writableCampaignsQuery } from "../queries";

const { t } = useAppI18n();
const { number } = useFormat();
const queryClient = useQueryClient();
const writable = useQuery(writableCampaignsQuery);

const data = computed(() => writable.data.value);
const overLimit = computed(() => !!data.value && data.value.campaigns.length > data.value.limit);

/** Ids checked now; follows the stored state until the owner changes something. */
const chosen = ref<string[]>([]);
const touched = ref(false);
watch(
  data,
  (next) => {
    if (next && !touched.value) chosen.value = next.campaigns.filter((campaign) => !campaign.readOnly).map((c) => c.campaignId);
  },
  { immediate: true },
);

const full = computed(() => !!data.value && chosen.value.length >= data.value.limit);
function toggle(campaignId: string, on: boolean): void {
  touched.value = true;
  saved.value = false;
  chosen.value = on ? [...chosen.value, campaignId] : chosen.value.filter((id) => id !== campaignId);
}

const saved = ref(false);
const failure = ref("");
const mutation = useMutation({ mutationFn: (ids: string[]) => chooseWritableCampaigns(ids) });

async function save(): Promise<void> {
  failure.value = "";
  if (chosen.value.length === 0) {
    failure.value = t("subscriptions.page.writable.none");
    return;
  }
  try {
    const next = await mutation.mutateAsync(chosen.value);
    queryClient.setQueryData(writableCampaignsQuery.queryKey, next);
    touched.value = false;
    saved.value = true;
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  }
}
</script>

<template>
  <SectionCard
    v-if="data && overLimit"
    :title="t('subscriptions.page.writable.title')"
    icon="ui-lock"
  >
    <form
      class="grid gap-4"
      novalidate
      data-track="subscription.writable"
      @submit.prevent="save"
    >
      <p class="text-ink-2">
        {{ t("subscriptions.page.writable.intro", data.limit, { limit: number(data.limit), count: number(data.campaigns.length) }) }}
      </p>
      <fieldset class="grid gap-1">
        <legend class="meta mb-1">
          {{ t("subscriptions.page.writable.chosen", { chosen: number(chosen.length), limit: number(data.limit) }) }}
        </legend>
        <div
          v-for="campaign in data.campaigns"
          :key="campaign.campaignId"
          class="flex flex-wrap items-center justify-between gap-2"
        >
          <CheckBox
            :model-value="chosen.includes(campaign.campaignId)"
            :label="campaign.name"
            :disabled="full && !chosen.includes(campaign.campaignId)"
            @update:model-value="toggle(campaign.campaignId, $event)"
          />
          <StatusBadge
            v-if="campaign.readOnly"
            status="READ_ONLY"
          />
        </div>
      </fieldset>
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("subscriptions.page.writable.saved") }}
      </InfoNote>
      <InfoNote
        v-else-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
      <div>
        <BaseButton
          type="submit"
          variant="primary"
          :loading="mutation.isPending.value"
          data-track="subscription.writable.save"
        >
          {{ t("subscriptions.page.writable.save") }}
        </BaseButton>
      </div>
    </form>
  </SectionCard>
</template>
