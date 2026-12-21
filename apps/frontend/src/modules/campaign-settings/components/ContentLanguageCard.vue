<script setup lang="ts">
/**
 * The language the campaign's content is shown and written in (game master); without one its owner's. Saves at once
 * like the units; a choice that didn't go through keeps its position and can be sent again.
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

import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";

import { updateContentFilter } from "../api";
import { settingsQuery } from "../queries";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);

const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateContentFilter>) => updateContentFilter(...args) });

type Form = { language: ContentLanguage | "" };

/** Sends the language against the version the settings have now. */
async function store(language: Form["language"]): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id) return;
  const updated = await updateMutation.mutateAsync([id, { language: language || null, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

const editing = useVersionedForm<Form>({
  stored: () => (settings.data.value ? { language: settings.data.value.contentFilter.language ?? "" } : null),
  blank: () => ({ language: "" }),
  key: () => campaignId.value,
  instant: { keys: ["language"], send: (_key, value) => store(value as Form["language"]), reload },
});
const { form, saved, failure, busy, conflict } = editing;
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

// i18n-dynamic: common.contentLanguage.names.*
const options = computed(() => [
  { value: "" as const, label: t("campaign-settings.contentLanguage.all") },
  ...CONTENT_LANGUAGES.map((value) => ({ value, label: t(`common.contentLanguage.names.${value}`) })),
]);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(
    () => {
      const stored = settings.data.value?.contentFilter;
      return stored && form.language !== (stored.language ?? "") ? store(form.language) : Promise.resolve();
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
      :title="t('campaign-settings.contentLanguage.title')"
      icon="nav-kompendium"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.contentLanguage.intro") }}
      </p>
      <FormField
        :label="t('common.contentLanguage.label')"
        name="language"
      >
        <SegmentedControl
          v-model="form.language"
          :options="options"
          :label="t('common.contentLanguage.label')"
          :disabled="readOnly"
          class="max-w-md"
        />
      </FormField>
    </SectionCard>
    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.contentLanguage.saved") }}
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
