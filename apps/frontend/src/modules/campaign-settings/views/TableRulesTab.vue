<script setup lang="ts">
/**
 * The game master writes the table rules (decision A14): house rules in Markdown, lines and veils
 * (one per line), the safety tools of the table and further notes. Every member reads them; the
 * players in their view under "Tischregeln". A safety tool saves as soon as it is ticked; the texts
 * save with the button, which also sends a tool that didn't go through.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FieldSaveState from "@/components/base/FieldSaveState.vue";
import FormField from "@/components/base/FormField.vue";
import TextArea from "@/components/base/TextArea.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";

import { type SafetyTool, type TableRules, updateTableRules } from "../api";
import { settingsQuery } from "../queries";
import { SAFETY_TOOLS } from "../safetyTools";

const ENTRY_MAX = 200;
const ENTRIES_MAX = 50;

const { t } = useAppI18n();
const formEl = ref<HTMLFormElement>();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
/** Archived campaigns are read-only until restored from the dashboard. */
// Archived, over the plan or being imported: nothing can be saved, so nothing can be changed.
const readOnly = computed(() => !!campaign.value?.readOnly);
const settings = useCampaignQuery(campaignId, settingsQuery);
const updateMutation = useMutation({
  mutationFn: (args: Parameters<typeof updateTableRules>) => updateTableRules(...args),
});

type Form = { houseRules: string; lines: string; veils: string; safetyTools: SafetyTool[]; notes: string };
const formOf = (rules: TableRules): Form => ({
  houseRules: rules.houseRules,
  lines: rules.lines.join("\n"),
  veils: rules.veils.join("\n"),
  safetyTools: [...rules.safetyTools],
  notes: rules.notes,
});
const entries = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Newer settings (another editor, realtime) only replace untouched fields; a 412 keeps the input. */
const editing = useVersionedForm<Form>({
  stored: () => (settings.data.value ? formOf(settings.data.value.tableRules) : null),
  blank: () => ({ houseRules: "", lines: "", veils: "", safetyTools: [], notes: "" }),
  key: () => campaignId.value,
  // The safety tools save at once, against the version the settings have when they go out.
  instant: {
    keys: ["safetyTools"],
    send: async (_key, value) => {
      const loaded = settings.data.value;
      const id = campaignId.value;
      if (!loaded || !id) return;
      const updated = await updateMutation.mutateAsync([id, { safetyTools: value as SafetyTool[], expectedVersion: loaded.version }]);
      queryClient.setQueryData(settingsQuery(id).queryKey, updated);
    },
    reload: async () => {
      if (campaignId.value) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
    },
  },
});
const { form, saved, failure, busy, conflict } = editing;
// Another tab or page asks first while the input isn't saved.
const leaveGuard = useLeaveGuard(() => editing.unsaved.value);
const errors = reactive({ lines: "", veils: "" });

function toggleTool(tool: SafetyTool, on: boolean): void {
  form.safetyTools = on
    ? SAFETY_TOOLS.filter((entry) => entry === tool || form.safetyTools.includes(entry))
    : form.safetyTools.filter((entry) => entry !== tool);
}

function entriesError(text: string): string {
  const list = entries(text);
  if (list.length > ENTRIES_MAX) return t("campaign-settings.tableRules.tooMany", { max: ENTRIES_MAX });
  if (list.some((entry) => entry.length > ENTRY_MAX)) return t("campaign-settings.tableRules.entryTooLong", { max: ENTRY_MAX });
  return "";
}

async function save(): Promise<void> {
  const loaded = settings.data.value;
  const id = campaignId.value;
  saved.value = false;
  failure.value = "";
  errors.lines = entriesError(form.lines);
  errors.veils = entriesError(form.veils);
  if (errors.lines || errors.veils) {
    void focusFirstInvalid(formEl.value);
    return;
  }
  if (!loaded || !id) return;

  await editing.submit(
    async () => {
      // Read after a safety tool still on its way is stored: its version, and only what is left.
      const latest = settings.data.value;
      if (!latest) return;
      const current = latest.tableRules;
      const next = {
        houseRules: form.houseRules,
        lines: entries(form.lines),
        veils: entries(form.veils),
        safetyTools: form.safetyTools,
        notes: form.notes,
      };
      // Only what changed, so a part somebody else changed meanwhile isn't overwritten unseen.
      const changes = Object.fromEntries(
        Object.entries(next).filter(([key, value]) => !same(value, current[key as keyof typeof next])),
      );
      if (Object.keys(changes).length === 0) return;
      const updated = await updateMutation.mutateAsync([id, { ...changes, expectedVersion: latest.version }]);
      queryClient.setQueryData(settingsQuery(id).queryKey, updated);
    },
    { reload: () => queryClient.invalidateQueries({ queryKey: settingsQuery(id).queryKey }) },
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
  <form
    v-else
    ref="formEl"
    novalidate
    class="flex flex-col gap-4"
    @submit.prevent="save"
  >
    <section
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('campaign-settings.tableRules.houseRules')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("campaign-settings.tableRules.houseRules") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.tableRules.intro") }}
        </p>
      </div>
      <div class="flex flex-col gap-4 pt-4 lg:pt-0 lg:pl-6">
        <FormField
          v-slot="field"
          :label="t('campaign-settings.tableRules.houseRules')"
          name="houseRules"
          :hint="t('campaign-settings.tableRules.houseRulesHint')"
        >
          <RichTextEditor
            :id="field.id"
            v-model="form.houseRules"
          />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('campaign-settings.tableRules.notes')"
          name="notes"
        >
          <TextArea
            :id="field.id"
            v-model="form.notes"
            :rows="3"
          />
        </FormField>
      </div>
    </section>

    <section
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('campaign-settings.tableRules.linesAndVeils')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("campaign-settings.tableRules.linesAndVeils") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.tableRules.linesAndVeilsIntro") }}
        </p>
      </div>
      <div class="grid gap-4 pt-4 lg:grid-cols-2 lg:pt-0 lg:pl-6">
        <FormField
          v-slot="field"
          :label="t('campaign-settings.tableRules.lines')"
          name="lines"
          :hint="t('campaign-settings.tableRules.linesHint')"
          :error="errors.lines"
        >
          <TextArea
            :id="field.id"
            v-model="form.lines"
            :rows="5"
            :placeholder="t('campaign-settings.tableRules.onePerLine')"
            :invalid="!!errors.lines"
          />
        </FormField>
        <FormField
          v-slot="field"
          :label="t('campaign-settings.tableRules.veils')"
          name="veils"
          :hint="t('campaign-settings.tableRules.veilsHint')"
          :error="errors.veils"
        >
          <TextArea
            :id="field.id"
            v-model="form.veils"
            :rows="5"
            :placeholder="t('campaign-settings.tableRules.onePerLine')"
            :invalid="!!errors.veils"
          />
        </FormField>
      </div>
    </section>

    <section
      class="card p-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] md:p-5"
      :aria-label="t('campaign-settings.tableRules.safetyTools')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
        <h2 class="section-title hidden text-brand lg:block">
          {{ t("campaign-settings.tableRules.safetyTools") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.tableRules.safetyToolsIntro") }}
        </p>
      </div>
      <ul class="flex flex-col gap-2 pt-4 lg:pt-0 lg:pl-6">
        <li
          v-for="tool in SAFETY_TOOLS"
          :key="tool"
        >
          <!-- i18n-dynamic: campaign-settings.safetyTools.* -->
          <CheckBox
            :model-value="form.safetyTools.includes(tool)"
            :label="t(`campaign-settings.safetyTools.${tool}.label`)"
            :description="t(`campaign-settings.safetyTools.${tool}.description`)"
            :disabled="readOnly"
            @update:model-value="toggleTool(tool, $event)"
          />
        </li>
        <li>
          <FieldSaveState name="safetyTools" />
        </li>
      </ul>
    </section>

    <div class="flex flex-col gap-2">
      <InfoNote
        v-if="saved"
        tone="ok"
        announce
      >
        {{ t("campaign-settings.tableRules.saved") }}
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
      v-if="!readOnly"
      :save-label="t('campaign-settings.tableRules.save')"
      :busy="busy"
      :unchanged="!editing.dirty.value"
      @discard="editing.discard()"
    />
  </form>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
