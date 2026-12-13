<script setup lang="ts">
/**
 * How the campaign's characters advance (game master): by experience points or by milestones, and
 * whether the hit points of a new level may be rolled. Each choice saves at once, like the group.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import FieldSaveState from "@/components/base/FieldSaveState.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { type ProgressionSettings, updateProgressionSettings } from "../api";
import { settingsQuery } from "../queries";

/** Both values of the section; each saves at once. */
const KEYS: (keyof ProgressionSettings)[] = ["mode", "rollHitPoints"];
const MODES: ProgressionSettings["mode"][] = ["XP", "MILESTONE"];

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);

// i18n-dynamic: campaign-settings.progression.modes.*
// i18n-dynamic: campaign-settings.progression.modeHints.*
const modeOptions = computed(() => MODES.map((mode) => ({ value: mode, label: t(`campaign-settings.progression.modes.${mode}`) })));
const modeHint = computed(() => t(`campaign-settings.progression.modeHints.${form.mode}`));

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updateProgressionSettings>) => updateProgressionSettings(...args),
});

/** Sends the given values against the version the settings have now. */
async function store(values: Partial<ProgressionSettings>): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id || Object.keys(values).length === 0) return;
  const updated = await updateMutation.mutateAsync([id, { ...values, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
  // Sheets say whether their character may level up.
  await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

/** Newer settings (realtime) only replace an untouched value. */
const editing = useVersionedForm<ProgressionSettings>({
  stored: () => (settings.data.value ? { ...settings.data.value.progression } : null),
  blank: () => ({ mode: "XP", rollHitPoints: false }),
  key: () => campaignId.value,
  instant: {
    keys: KEYS,
    send: (key, value) => store({ [key]: value }),
    reload,
  },
});
const { form, saved, failure, busy, conflict } = editing;
// Another tab or page asks first while a value isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(
    () => {
      const stored = settings.data.value?.progression;
      if (!stored) return Promise.resolve();
      return store(Object.fromEntries(KEYS.filter((key) => form[key] !== stored[key]).map((key) => [key, form[key]])));
    },
    { reload },
  );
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
  <form
    v-else-if="settings.data.value"
    novalidate
    @submit.prevent="save"
  >
    <SectionCard
      :title="t('campaign-settings.progression.title')"
      icon="ui-star"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.progression.intro") }}
      </p>
      <FormField
        v-slot="field"
        :label="t('campaign-settings.progression.mode')"
        :hint="modeHint"
        name="mode"
      >
        <SelectInput
          :id="field.id"
          v-model="form.mode"
          :options="modeOptions"
          :aria-describedby="field.describedby"
          :disabled="readOnly"
        />
      </FormField>
      <div class="mt-4 flex flex-col gap-1">
        <ToggleSwitch
          v-model="form.rollHitPoints"
          :label="t('campaign-settings.progression.rollHitPoints')"
          :description="t('campaign-settings.progression.rollHitPointsHint')"
          :disabled="readOnly"
        />
        <FieldSaveState name="rollHitPoints" />
      </div>
    </SectionCard>
    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.progression.saved") }}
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
