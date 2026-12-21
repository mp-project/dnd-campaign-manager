<script setup lang="ts">
/**
 * The group encounters are planned for until the campaign has characters (game master): how many
 * characters and of which level. Each choice saves at once and tells at itself how it went; one that
 * didn't go through keeps its value and brings a save button that sends it again. Encounters with a
 * group of their own keep it.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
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

import { type PartySettings, updatePartySettings } from "../api";
import { settingsQuery } from "../queries";

/** Both values of the section; each saves at once. */
const KEYS: (keyof PartySettings)[] = ["size", "level"];
const PARTY_SIZE_MAX = 10;
const LEVEL_MAX = 20;

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);

const sizeOptions = computed(() =>
  Array.from({ length: PARTY_SIZE_MAX }, (_, index) => ({ value: index + 1, label: t("campaign-settings.party.sizeOption", index + 1, { count: index + 1 }) })),
);
const levelOptions = computed(() =>
  Array.from({ length: LEVEL_MAX }, (_, index) => ({ value: index + 1, label: t("campaign-settings.party.levelOption", { level: index + 1 }) })),
);

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updatePartySettings>) => updatePartySettings(...args),
});

/** Sends the given values against the version the settings have now. */
async function store(values: Partial<PartySettings>): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id || Object.keys(values).length === 0) return;
  const updated = await updateMutation.mutateAsync([id, { ...values, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
  // Encounters without a group of their own are rated for this one.
  await queryClient.invalidateQueries({ queryKey: campaignKey(id, "encounters") });
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

/** Newer settings (realtime) only replace an untouched value. */
const editing = useVersionedForm<PartySettings>({
  stored: () => (settings.data.value ? { ...settings.data.value.party } : null),
  blank: () => ({ size: 4, level: 1 }),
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
      const stored = settings.data.value?.party;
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
      :title="t('campaign-settings.party.title')"
      icon="ui-users"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.party.intro") }}
      </p>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="field"
          :label="t('campaign-settings.party.size')"
          name="size"
        >
          <SelectInput
            :id="field.id"
            v-model="form.size"
            :options="sizeOptions"
            :disabled="readOnly"
          />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('campaign-settings.party.level')"
          name="level"
        >
          <SelectInput
            :id="field.id"
            v-model="form.level"
            :options="levelOptions"
            :disabled="readOnly"
          />
        </FormField>
      </div>
    </SectionCard>
    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.party.saved") }}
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
