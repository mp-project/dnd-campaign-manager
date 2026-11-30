<script setup lang="ts">
/**
 * The game master writes the table rules (decision A14): house rules in Markdown, lines and veils
 * (one per line), the safety tools of the table and further notes. Every member reads them; the
 * players in their view under "Tischregeln".
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import TextArea from "@/components/base/TextArea.vue";
import FormFooter from "@/components/page/FormFooter.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { errorMessageKey, isVersionConflict } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import { type SafetyTool, type TableRules, updateTableRules } from "../api";
import { settingsQuery } from "../queries";
import { SAFETY_TOOLS } from "../safetyTools";

const ENTRY_MAX = 200;
const ENTRIES_MAX = 50;

const { t } = useAppI18n();
const queryClient = useQueryClient();
const { campaign, campaignId } = useCurrentCampaign();
/** Archived campaigns are read-only until restored from the dashboard. */
const archived = computed(() => !!campaign.value?.archivedAt);
const settings = useQuery(computed(() => ({ ...settingsQuery(campaignId.value ?? ""), enabled: !!campaignId.value })));

type Form = { houseRules: string; lines: string; veils: string; safetyTools: SafetyTool[]; notes: string };
const form = reactive<Form>({ houseRules: "", lines: "", veils: "", safetyTools: [], notes: "" });
const errors = reactive({ lines: "", veils: "" });
const saved = ref(false);
const failure = ref("");
const busy = ref(false);
/** What the form was filled with; newer settings only replace untouched fields. */
let base: Form = { ...form };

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

watch(
  () => settings.data.value,
  (loaded) => {
    if (!loaded) return;
    const next = formOf(loaded.tableRules);
    for (const key of Object.keys(next) as Array<keyof Form>) {
      if (same(form[key], base[key])) (form as Record<keyof Form, unknown>)[key] = next[key];
    }
    base = next;
  },
  { immediate: true },
);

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
  saved.value = false;
  failure.value = "";
  errors.lines = entriesError(form.lines);
  errors.veils = entriesError(form.veils);
  if (!loaded || !campaignId.value || errors.lines || errors.veils) return;

  const current = loaded.tableRules;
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
  if (Object.keys(changes).length === 0) {
    saved.value = true;
    return;
  }

  busy.value = true;
  try {
    const updated = await updateTableRules(campaignId.value, { ...changes, expectedVersion: loaded.version });
    queryClient.setQueryData(settingsQuery(campaignId.value).queryKey, updated);
    saved.value = true;
  } catch (error) {
    failure.value = t(errorMessageKey(error));
    if (isVersionConflict(error)) await queryClient.invalidateQueries({ queryKey: settingsQuery(campaignId.value).queryKey });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <p
    v-if="settings.isPending.value"
    class="meta"
  >
    {{ t("common.states.loading") }}
  </p>
  <InfoNote
    v-else-if="settings.isError.value"
    tone="danger"
  >
    {{ t(errorMessageKey(settings.error.value)) }}
  </InfoNote>
  <form
    v-else
    novalidate
    class="flex flex-col gap-4"
    @submit.prevent="save"
  >
    <section
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('campaign-settings.tableRules.houseRules')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title hidden text-brand md:block">
          {{ t("campaign-settings.tableRules.houseRules") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.tableRules.intro") }}
        </p>
      </div>
      <div class="flex flex-col gap-4 pt-4 md:pt-0 md:pl-6">
        <FormField
          v-slot="field"
          :label="t('campaign-settings.tableRules.houseRules')"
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
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('campaign-settings.tableRules.linesAndVeils')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title hidden text-brand md:block">
          {{ t("campaign-settings.tableRules.linesAndVeils") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.tableRules.linesAndVeilsIntro") }}
        </p>
      </div>
      <div class="grid gap-4 pt-4 md:grid-cols-2 md:pt-0 md:pl-6">
        <FormField
          v-slot="field"
          :label="t('campaign-settings.tableRules.lines')"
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
      class="card p-4 md:grid md:grid-cols-[15rem_1fr] md:p-5"
      :aria-label="t('campaign-settings.tableRules.safetyTools')"
    >
      <div class="flex flex-col gap-2 border-b border-line pb-4 md:border-r md:border-b-0 md:pr-5 md:pb-0">
        <h2 class="section-title hidden text-brand md:block">
          {{ t("campaign-settings.tableRules.safetyTools") }}
        </h2>
        <p class="text-ink-2">
          {{ t("campaign-settings.tableRules.safetyToolsIntro") }}
        </p>
      </div>
      <ul class="flex flex-col gap-2 pt-4 md:pt-0 md:pl-6">
        <li
          v-for="tool in SAFETY_TOOLS"
          :key="tool"
        >
          <!-- i18n-dynamic: campaign-settings.safetyTools.* -->
          <CheckBox
            :model-value="form.safetyTools.includes(tool)"
            :label="t(`campaign-settings.safetyTools.${tool}.label`)"
            :description="t(`campaign-settings.safetyTools.${tool}.description`)"
            @update:model-value="toggleTool(tool, $event)"
          />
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
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </div>
    <FormFooter
      v-if="!archived"
      :save-label="t('campaign-settings.tableRules.save')"
      :busy="busy"
      @save="save"
      @discard="settings.data.value && Object.assign(form, formOf(settings.data.value.tableRules)); saved = false; failure = ''"
    />
  </form>
</template>
