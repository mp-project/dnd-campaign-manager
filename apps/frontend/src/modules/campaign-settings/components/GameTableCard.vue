<script setup lang="ts">
/**
 * How the game table shows the running session (game master): an open book or one sheet to scroll.
 * Saves at once like the units beside it.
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

import { type GameTableSettings, updateGameTableSettings } from "../api";
import { settingsQuery } from "../queries";

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);

const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateGameTableSettings>) => updateGameTableSettings(...args) });

/** Sends the given choice against the version the settings have now. */
async function store(changes: Partial<GameTableSettings>): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id || Object.keys(changes).length === 0) return;
  const updated = await updateMutation.mutateAsync([id, { ...changes, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

const editing = useVersionedForm<GameTableSettings>({
  stored: () => (settings.data.value ? { ...settings.data.value.gameTable } : null),
  blank: () => ({ view: "BOOK" }),
  key: () => campaignId.value,
  instant: { keys: ["view"], send: (_key, value) => store({ view: value as GameTableSettings["view"] }), reload },
});
const { form, saved, failure, busy, conflict } = editing;
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

const options = computed(() => [
  { value: "BOOK" as const, label: t("campaign-settings.gameTable.BOOK") },
  { value: "SCROLL" as const, label: t("campaign-settings.gameTable.SCROLL") },
]);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(
    () => {
      const stored = settings.data.value?.gameTable;
      return stored && form.view !== stored.view ? store({ view: form.view }) : Promise.resolve();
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
      :title="t('campaign-settings.gameTable.title')"
      icon="nav-spielbrett"
    >
      <p class="mb-3 text-ink-2">
        {{ t("campaign-settings.gameTable.intro") }}
      </p>
      <FormField
        :label="t('campaign-settings.gameTable.view')"
        name="view"
      >
        <SegmentedControl
          v-model="form.view"
          :options="options"
          :label="t('campaign-settings.gameTable.view')"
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
        {{ t("campaign-settings.gameTable.saved") }}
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
