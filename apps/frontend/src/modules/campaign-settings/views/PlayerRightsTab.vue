<script setup lang="ts">
/**
 * The game master decides what players may do beyond reading. Each right is a switch that saves at
 * once and tells at the switch how it went; only rights something checks are shown (sharing notes,
 * tracking the live state and running the inventory of own characters). A switch that didn't go through keeps its position and brings a save button that sends it
 * again.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { MessageKey } from "@/core/i18n/keys";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { type PlayerRights, updatePlayerRights } from "../api";
import { settingsQuery } from "../queries";

type Right = keyof PlayerRights;

const RIGHTS: { key: Right; label: MessageKey; hint: MessageKey }[] = [
  {
    key: "shareNotes",
    label: "campaign-settings.playerRights.shareNotes",
    hint: "campaign-settings.playerRights.shareNotesHint",
  },
  {
    key: "changeHitPoints",
    label: "campaign-settings.playerRights.changeHitPoints",
    hint: "campaign-settings.playerRights.changeHitPointsHint",
  },
  {
    key: "manageInventory",
    label: "campaign-settings.playerRights.manageInventory",
    hint: "campaign-settings.playerRights.manageInventoryHint",
  },
];

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
// Archived, over the plan or being imported: nothing can be saved, so nothing can be changed.
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);

const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updatePlayerRights>) => updatePlayerRights(...args),
});

/** Sends the given rights against the version the settings have now. */
async function store(rights: Partial<PlayerRights>): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  if (!loaded || !id || Object.keys(rights).length === 0) return;
  const updated = await updateMutation.mutateAsync([id, { ...rights, expectedVersion: loaded.version }]);
  queryClient.setQueryData(settingsQuery(id).queryKey, updated);
}

const reload = async () => {
  if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
};

/** Newer settings (another editor, realtime) only replace untouched switches. */
const editing = useVersionedForm<PlayerRights>({
  stored: () => (settings.data.value ? { ...settings.data.value.playerRights } : null),
  blank: () => ({ shareNotes: true, changeHitPoints: true, manageInventory: true }),
  key: () => campaignId.value,
  instant: {
    keys: RIGHTS.map((right) => right.key),
    send: (key, value) => store({ [key]: value as boolean }),
    reload,
  },
});
const { form, saved, failure, busy, conflict } = editing;
// Another tab or page asks first while a switch isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);

/** Sends again what didn't go through at once (the button shows only then). */
async function save(): Promise<void> {
  await editing.submit(
    () => {
      const stored = settings.data.value?.playerRights;
      if (!stored) return Promise.resolve();
      return store(Object.fromEntries(RIGHTS.filter(({ key }) => form[key] !== stored[key]).map(({ key }) => [key, form[key]])));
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
  <form
    v-else-if="settings.data.value"
    novalidate
    @submit.prevent="save"
  >
    <SectionCard
      :title="t('campaign-settings.playerRights.title')"
      icon="ui-key"
    >
      <p class="mb-2 text-ink-2">
        {{ t("campaign-settings.playerRights.intro") }}
      </p>
      <div class="flex flex-col divide-y divide-line">
        <div
          v-for="right in RIGHTS"
          :key="right.key"
          class="flex flex-col gap-1 py-2"
        >
          <ToggleSwitch
            v-model="form[right.key]"
            :label="t(right.label)"
            :description="t(right.hint)"
            :disabled="readOnly"
          />
          <FieldSaveState :name="right.key" />
        </div>
      </div>
    </SectionCard>
    <div class="mt-4 flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.playerRights.saved") }}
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
