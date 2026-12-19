<script setup lang="ts">
/**
 * „Aus Export importieren“ on the dashboard: a new campaign built from an export's ZIP. The file is
 * sent and checked by the worker; then what it holds (counted by area, with its files) is shown with
 * the name and ruleset of the new campaign, the export's preselected. Confirming creates the
 * campaign at once (read-only while the worker builds it; the dashboard shows how far it got) and
 * closes the dialog; a toast tells once it is done (`ReadyWatcher`). Closing before that keeps the
 * checked file, the dashboard offers to go on with it (`resumeId`).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { rulesetsQuery } from "@/modules/campaigns/queries";

import { confirmOwnCampaignImport, deleteOwnCampaignImport, uploadOwnCampaignImport } from "../api";
import { useImportErrorText } from "../errors";
import { EXPORT_AREAS, areaCount, campaignImportStage, rememberPendingImport, rulesetFor } from "../model";
import { ownCampaignImportQuery, ownCampaignImportsQuery } from "../queries";
import ImportFormatInfo from "./ImportFormatInfo.vue";

const open = defineModel<boolean>({ default: false });
/** An import of the account to go on with (checked, or still being checked). */
const props = defineProps<{ resumeId?: string | null }>();

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const importErrorText = useImportErrorText();
const queryClient = useQueryClient();
const rulesets = useQuery(rulesetsQuery);

const importId = ref<string | null>(null);
const file = ref<File | null>(null);
const refused = ref(false);
const dragging = ref(false);
const sentBytes = ref(0);
const failure = ref("");
const input = ref<HTMLInputElement | null>(null);
const formEl = ref<HTMLFormElement>();
const form = reactive({ name: "", rulesetId: "" });
const errors = reactive({ name: "", rulesetId: "" });
/** The import whose values filled the form, so newer data never overwrites what was typed. */
let filledFrom: string | null = null;

const row = useQuery(
  computed(() => ({
    ...ownCampaignImportQuery(importId.value ?? ""),
    enabled: !!importId.value,
  })),
);
const stage = computed(() => (row.data.value ? campaignImportStage(row.data.value) : null));
const holds = computed(() => row.data.value?.preview?.campaign);
const counts = computed(() => Object.fromEntries((holds.value?.files ?? []).map((entry) => [entry.file, entry.records])));
const areas = computed(() =>
  EXPORT_AREAS.map((area) => ({
    ...area,
    total: areaCount(area, counts.value),
    files: area.files.filter((name) => (counts.value[name] ?? 0) > 0).map((name) => ({ name, count: counts.value[name] ?? 0 })),
  })).filter((area) => area.total > 0),
);
const exportRuleset = computed(() => rulesetFor(holds.value, rulesets.data.value?.data ?? []));
const otherRuleset = computed(() => !!holds.value?.ruleset && !!form.rulesetId && form.rulesetId !== exportRuleset.value);

// Also when mounted already open (the marketplace mounts it with the adopted import).
watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    importId.value = props.resumeId ?? null;
    file.value = null;
    refused.value = false;
    sentBytes.value = 0;
    failure.value = "";
    filledFrom = null;
    Object.assign(errors, { name: "", rulesetId: "" });
  },
  { immediate: true },
);

// The form starts from what the export holds, once (later changes of the row keep the input).
watch(
  [holds, () => rulesets.data.value?.data],
  ([value, list]) => {
    if (!value || !list || filledFrom === importId.value) return;
    filledFrom = importId.value;
    form.name = value.name;
    form.rulesetId = rulesetFor(value, list);
  },
  { immediate: true },
);

function take(chosen: File | null | undefined): void {
  if (!chosen) return;
  refused.value = !chosen.name.toLowerCase().endsWith(".zip");
  file.value = refused.value ? null : chosen;
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  take(event.dataTransfer?.files[0]);
}

const upload = useMutation({
  mutationFn: (chosen: File) => uploadOwnCampaignImport(chosen, (sent) => (sentBytes.value = sent)),
});
const confirm = useMutation({
  mutationFn: (body: { id: string; name: string; rulesetId: string }) => confirmOwnCampaignImport(body.id, { name: body.name, rulesetId: body.rulesetId }),
});
const discard = useMutation({ mutationFn: (id: string) => deleteOwnCampaignImport(id) });
const busy = computed(() => upload.isPending.value || confirm.isPending.value || discard.isPending.value);

async function send(): Promise<void> {
  if (!file.value) return;
  failure.value = "";
  sentBytes.value = 0;
  try {
    const created = await upload.mutateAsync(file.value);
    importId.value = created.id;
    queryClient.setQueryData(ownCampaignImportQuery(created.id).queryKey, created);
    await queryClient.invalidateQueries({ queryKey: ownCampaignImportsQuery.queryKey });
  } catch (error) {
    failure.value = importErrorText(error);
  }
}

/** Drops the import (a failed or checked one) and starts over with another file. */
async function startOver(): Promise<void> {
  const id = importId.value;
  failure.value = "";
  try {
    if (id) await discard.mutateAsync(id);
    importId.value = null;
    file.value = null;
    await queryClient.invalidateQueries({ queryKey: ownCampaignImportsQuery.queryKey });
  } catch (error) {
    failure.value = importErrorText(error);
  }
}

async function submit(): Promise<void> {
  const id = importId.value;
  if (!id || stage.value !== "decide") return;
  failure.value = "";
  const name = form.name.trim();
  errors.name = name.length >= 1 && name.length <= 160 ? "" : t("campaigns.create.nameRequired");
  errors.rulesetId = form.rulesetId ? "" : t("campaigns.create.rulesetRequired");
  if (errors.name || errors.rulesetId) {
    void focusFirstInvalid(formEl.value);
    return;
  }
  try {
    const confirmed = await confirm.mutateAsync({ id, name, rulesetId: form.rulesetId });
    if (confirmed.campaignId) rememberPendingImport({ campaignId: confirmed.campaignId, importId: id, contentType: confirmed.contentType });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: myCampaignsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: ownCampaignImportsQuery.queryKey }),
    ]);
    open.value = false;
    toast.show(t("import-export.campaignImport.started", { name }));
  } catch (error) {
    failure.value = importErrorText(error);
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('import-export.campaignImport.title')"
    width="680px"
    :close-label="t('common.actions.close')"
    :busy="busy"
  >
    <template #actions>
      <ImportFormatInfo scope="campaign" />
    </template>
    <SkeletonSwitch :loading="!!importId && row.isPending.value">
      <template #skeleton>
        <div class="flex flex-col gap-3">
          <Skeleton shape="heading" />
          <Skeleton
            shape="block"
            height="8rem"
          />
        </div>
      </template>

      <!-- 1. The file. -->
      <div
        v-if="!importId"
        class="flex flex-col gap-4"
      >
        <p class="text-ink-2">
          {{ t("import-export.campaignImport.intro") }}
        </p>
        <button
          type="button"
          class="flex w-full flex-col items-center gap-1 rounded-card border border-dashed border-gold p-5 text-center transition-colors"
          :class="dragging ? 'bg-parchment-sunk' : 'bg-parchment-card/60 hover:bg-parchment-sunk'"
          :disabled="upload.isPending.value"
          data-track="import-export.campaignImport.choose"
          @click="input?.click()"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="onDrop"
        >
          <Icon
            name="ui-upload"
            :size="32"
            class="text-brand"
          />
          <span class="font-semibold">{{ t("import-export.import.drop") }}</span>
          <span class="text-brand underline">{{ t("import-export.import.choose") }}</span>
          <span class="meta">{{ t("import-export.campaignImport.formats") }}</span>
        </button>
        <input
          ref="input"
          type="file"
          accept=".zip,application/zip"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          @change="take(($event.target as HTMLInputElement).files?.[0]); ($event.target as HTMLInputElement).value = ''"
        >
        <p
          v-if="refused"
          class="flex items-center gap-1.5 text-[0.875rem] text-danger"
          role="alert"
        >
          <Icon
            name="ui-alert"
            :size="16"
          />{{ t("import-export.campaignImport.wrongType") }}
        </p>
        <div
          v-if="file"
          class="flex items-center gap-3 rounded-card border border-line bg-parchment-card p-3"
        >
          <Icon
            name="ui-file"
            :size="28"
            class="shrink-0"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">
              {{ file.name }}
            </p>
            <p class="meta num">
              {{ format.bytes(file.size) }}
            </p>
            <div
              v-if="upload.isPending.value"
              class="mt-2 h-2 w-full overflow-hidden rounded-full bg-parchment-sunk"
              role="progressbar"
              :aria-valuenow="Math.round((sentBytes / Math.max(1, file.size)) * 100)"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="t('import-export.import.uploading')"
            >
              <div
                class="h-full rounded-full bg-gold transition-[width]"
                :style="{ width: `${(sentBytes / Math.max(1, file.size)) * 100}%` }"
              />
            </div>
          </div>
          <IconButton
            icon="aktion-loeschen"
            :label="t('import-export.import.removeFile', { name: file.name })"
            :disabled="upload.isPending.value"
            @click="file = null"
          />
        </div>
        <InfoNote>{{ t("import-export.campaignImport.checkedFirst") }}</InfoNote>
      </div>

      <!-- 2. The worker reads the file. -->
      <div
        v-else-if="stage === 'upload' || stage === 'check'"
        class="flex flex-col items-center gap-3 py-8 text-center"
        aria-live="polite"
      >
        <Icon
          name="ui-refresh"
          :size="32"
          class="animate-spin text-gold motion-reduce:animate-none"
        />
        <p class="font-semibold">
          {{ t("import-export.import.checking") }}
        </p>
        <p class="meta">
          {{ row.data.value?.fileName }}
        </p>
      </div>

      <!-- 3. What it holds, and the new campaign. -->
      <form
        v-else-if="stage === 'decide' && holds"
        id="import-campaign"
        ref="formEl"
        class="flex flex-col gap-5"
        novalidate
        @submit.prevent="submit"
      >
        <section>
          <h3 class="label mb-2">
            {{ t("import-export.campaignImport.holds") }}
          </h3>
          <ul class="grid gap-2 sm:grid-cols-2">
            <li
              v-for="area in areas"
              :key="area.id"
              class="flex gap-3 rounded-card border border-line bg-parchment-card p-3"
            >
              <Icon
                :name="area.icon"
                :size="24"
                class="shrink-0 text-gold"
              />
              <div class="min-w-0">
                <p class="font-semibold">
                  <!-- i18n-dynamic: import-export.areas.* -->
                  {{ t(`import-export.areas.${area.id}`) }}
                </p>
                <p class="meta">
                  <!-- i18n-dynamic: import-export.files.* -->
                  {{ format.list(area.files.map((entry) => t(`import-export.files.${entry.name}` as never, entry.count, { count: entry.count }))) }}
                </p>
              </div>
            </li>
            <li
              v-if="(row.data.value?.preview?.mediaFiles ?? 0) > 0"
              class="flex gap-3 rounded-card border border-line bg-parchment-card p-3"
            >
              <Icon
                name="ui-file"
                :size="24"
                class="shrink-0 text-gold"
              />
              <div class="min-w-0">
                <p class="font-semibold">
                  {{ t("import-export.areas.media") }}
                </p>
                <p class="meta num">
                  {{
                    t("import-export.export.mediaSize", row.data.value?.preview?.mediaFiles ?? 0, {
                      count: row.data.value?.preview?.mediaFiles ?? 0,
                      size: format.bytes(row.data.value?.preview?.mediaBytes ?? 0),
                    })
                  }}
                </p>
              </div>
            </li>
          </ul>
          <p class="meta mt-2">
            {{ t("import-export.campaignImport.leftOut") }}
          </p>
        </section>

        <FormField
          v-slot="field"
          name="name"
          :label="t('campaigns.create.name')"
          :error="errors.name"
          required
        >
          <TextInput
            :id="field.id"
            v-model="form.name"
            maxlength="160"
            :invalid="field.invalid"
            :aria-describedby="field.describedby"
            :aria-required="field.required || undefined"
          />
        </FormField>

        <fieldset>
          <legend class="label mb-2">
            {{ t("campaigns.create.ruleset") }}<span
              class="ml-1 text-brand"
              aria-hidden="true"
            >*</span>
          </legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <RadioCard
              v-for="ruleset in rulesets.data.value?.data"
              :key="ruleset.id"
              v-model="form.rulesetId"
              name="ruleset"
              :value="ruleset.id"
              :label="ruleset.name"
              :description="
                ruleset.id === exportRuleset
                  ? t('import-export.campaignImport.rulesetOfExport', { year: ruleset.editionYear })
                  : t('campaigns.create.edition', { year: ruleset.editionYear })
              "
              icon="nav-regelwerk"
            />
          </div>
          <p
            v-if="errors.rulesetId"
            class="mt-2 flex items-center gap-1.5 text-[0.875rem] text-danger"
          >
            <Icon
              name="ui-alert"
              :size="16"
            />{{ errors.rulesetId }}
          </p>
        </fieldset>
        <InfoNote :tone="otherRuleset ? 'warn' : 'info'">
          {{ otherRuleset ? t("import-export.campaignImport.otherRuleset") : t("import-export.campaignImport.rulesetHint") }}
        </InfoNote>
      </form>

      <!-- The file couldn't be read, or what it built failed. -->
      <InfoNote
        v-else-if="stage === 'failed'"
        tone="danger"
        announce
      >
        <!-- i18n-dynamic: import-export.import.failure.* -->
        {{ t(`import-export.import.failure.${row.data.value?.failure ?? "unexpected"}` as never) }}
      </InfoNote>

      <!-- Already confirmed (another tab): the dashboard shows it. -->
      <InfoNote v-else>
        {{ t("import-export.campaignImport.alreadyStarted") }}
      </InfoNote>

      <InfoNote
        v-if="failure"
        class="mt-4"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </SkeletonSwitch>

    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="open = false"
      >
        {{ stage === "decide" ? t("import-export.campaignImport.later") : t("common.actions.close") }}
      </BaseButton>
      <BaseButton
        v-if="stage === 'decide' || stage === 'failed'"
        icon="aktion-loeschen"
        :loading="discard.isPending.value"
        :disabled="busy && !discard.isPending.value"
        data-track="import-export.campaignImport.otherFile"
        @click="startOver"
      >
        {{ t("import-export.import.otherFile") }}
      </BaseButton>
      <BaseButton
        v-if="!importId"
        variant="primary"
        icon="ui-upload"
        :disabled="!file || (busy && !upload.isPending.value)"
        :loading="upload.isPending.value"
        data-track="import-export.campaignImport.send"
        @click="send"
      >
        {{ t("import-export.import.checkFile") }}
      </BaseButton>
      <BaseButton
        v-else-if="stage === 'decide'"
        variant="primary"
        type="submit"
        form="import-campaign"
        icon="aktion-hinzufuegen"
        :loading="confirm.isPending.value"
        :disabled="busy && !confirm.isPending.value"
        data-track="import-export.campaignImport.confirm"
      >
        {{ t("import-export.campaignImport.confirm") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
