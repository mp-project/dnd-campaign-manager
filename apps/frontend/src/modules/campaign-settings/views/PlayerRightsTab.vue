<script setup lang="ts">
/**
 * The game master decides what players may do beyond reading. Each right is a switch that saves at
 * once; only rights something checks are shown (today sharing notes). A failed save puts the switch
 * back and names the error.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import { errorMessageKey, isVersionConflict } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";

import { type PlayerRights, updatePlayerRights } from "../api";
import { settingsQuery } from "../queries";

type Right = keyof PlayerRights;

const RIGHTS: { key: Right; label: MessageKey; hint: MessageKey }[] = [
  {
    key: "shareNotes",
    label: "campaign-settings.playerRights.shareNotes",
    hint: "campaign-settings.playerRights.shareNotesHint",
  },
];

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const archived = computed(() => !!campaign.value?.archivedAt);
const settings = useCampaignQuery(campaignId, settingsQuery);

const busy = ref<Right | null>(null);
const failure = ref("");
const saved = ref(false);

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updatePlayerRights>) => updatePlayerRights(...args),
});

async function change(right: Right, value: boolean): Promise<void> {
  const loaded = settings.data.value;
  if (!loaded || !campaignId.value || busy.value) return;
  busy.value = right;
  failure.value = "";
  saved.value = false;
  try {
    const updated = await updateMutation.mutateAsync([campaignId.value, { [right]: value, expectedVersion: loaded.version }]);
    queryClient.setQueryData(settingsQuery(campaignId.value).queryKey, updated);
    saved.value = true;
  } catch (error) {
    failure.value = t(errorMessageKey(error));
    if (isVersionConflict(error)) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <SkeletonSwitch
    v-if="settings.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton
        no-footer
        :fields="2"
      />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else-if="settings.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(settings.error.value)) }}
  </InfoNote>
  <SectionCard
    v-else-if="settings.data.value"
    :title="t('campaign-settings.playerRights.title')"
    icon="ui-key"
  >
    <p class="mb-2 text-ink-2">
      {{ t("campaign-settings.playerRights.intro") }}
    </p>
    <div class="flex flex-col divide-y divide-line">
      <ToggleSwitch
        v-for="right in RIGHTS"
        :key="right.key"
        :model-value="settings.data.value.playerRights[right.key]"
        :label="t(right.label)"
        :description="t(right.hint)"
        :disabled="archived || busy !== null"
        class="py-2"
        @update:model-value="change(right.key, $event)"
      />
    </div>
    <p
      class="mt-3 min-h-6"
      aria-live="polite"
    >
      <span
        v-if="failure"
        class="text-danger"
      >{{ failure }}</span>
      <span
        v-else-if="saved"
        class="meta"
      >{{ t("campaign-settings.playerRights.saved") }}</span>
    </p>
  </SectionCard>
</template>
