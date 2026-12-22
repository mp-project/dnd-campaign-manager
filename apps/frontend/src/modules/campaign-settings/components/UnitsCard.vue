<script setup lang="ts">
/**
 * The units the campaign shows distances and weights in (game master). Saves at once like the player rights
 * and tells at the choice how it went; a choice that didn't go through keeps its position and
 * brings a save button that sends it again.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { type Units, updateUnits } from "../api";
import { settingsQuery } from "../queries";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);

const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateUnits>) => updateUnits(...args) });

/** Sends the given units against the version the settings have now. */
async function store(units: Partial<Units>): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id || Object.keys(units).length === 0) return;
  const updated = await updateMutation.mutateAsync([id, { ...units, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

const editing = useVersionedForm<Units>({
  stored: () => (settings.data.value ? { ...settings.data.value.units } : null),
  blank: () => ({ distance: "FEET", weight: "POUNDS" }),
  key: () => campaignId.value,
  instant: { keys: ["distance", "weight"], send: (key, value) => store({ [key]: value }), reload },
});
const { form, saved, failure, busy, conflict } = editing;
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

const distances = computed(() => [
  { value: "FEET" as const, label: t("campaign-settings.units.FEET") },
  { value: "METRES" as const, label: t("campaign-settings.units.METRES") },
]);
const weights = computed(() => [
  { value: "POUNDS" as const, label: t("campaign-settings.units.POUNDS") },
  { value: "KILOGRAMS" as const, label: t("campaign-settings.units.KILOGRAMS") },
]);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(
    () => {
      const stored = settings.data.value?.units;
      if (!stored) return Promise.resolve();
      return store({
        ...(form.distance !== stored.distance ? { distance: form.distance } : {}),
        ...(form.weight !== stored.weight ? { weight: form.weight } : {}),
      });
    },
    { reload },
  );
}
</script>

<template>
  <form
    v-if="settings.data.value"
    novalidate
    @submit.prevent="save"
  >
    <SectionCard
      :title="t('campaign-settings.units.title')"
      icon="orig-quest-kompass"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.units.intro") }}
      </p>
      <FormField
        :label="t('campaign-settings.units.distance')"
        name="distance"
      >
        <SegmentedControl
          v-model="form.distance"
          :options="distances"
          :label="t('campaign-settings.units.distance')"
          :disabled="readOnly"
          class="max-w-sm"
        />
      </FormField>
      <FormField
        :label="t('campaign-settings.units.weight')"
        name="weight"
        class="mt-4"
      >
        <SegmentedControl
          v-model="form.weight"
          :options="weights"
          :label="t('campaign-settings.units.weight')"
          :disabled="readOnly"
          class="max-w-sm"
        />
      </FormField>
    </SectionCard>
    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.units.saved") }}
      </InfoNote>
      <VersionConflictNote
        v-if="conflict"
        :busy="busy"
        :asked="editing.asked.value"
        @reload="editing.discard()"
        @keep="editing.keep(save)"
      />
      <InfoNote
        v-else-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <FormFooter
      v-if="!readOnly && (editing.dirty.value || busy)"
      :busy="busy"
      :unchanged="!editing.dirty.value"
      @discard="editing.discard()"
    />
  </form>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
