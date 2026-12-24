<script setup lang="ts">
/**
 * Import of one kind of content (child route `…/importieren` of its list, game master and editors):
 * a file (an export's ZIP or a filled-in template) is uploaded and checked by the worker; the check
 * shows each entry (new, duplicate, notes) with a choice; the worker then writes them with live
 * progress. `?import=<id>` holds the import, so a reload or the settings tab „Daten“ opens it again.
 * Closing leaves an import as it is (a running one goes on, the tab tells when it is done);
 * „Verwerfen“ drops a checked one.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import StepIndicator from "@/components/content/StepIndicator.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";

import {
  type CampaignImport,
  confirmCampaignImport,
  resumeCampaignImport,
  deleteCampaignImport,
  type ImportEntryAction,
  type ImportStrategy,
  uploadCampaignImport,
} from "../api";
import CheckBox from "@/components/base/CheckBox.vue";

import DatasetSummary from "../components/DatasetSummary.vue";
import ImportCheckStep from "../components/ImportCheckStep.vue";
import ImportFileStep from "../components/ImportFileStep.vue";
import ImportWriteStep from "../components/ImportWriteStep.vue";
import { useImportErrorText } from "../errors";
import { drawerShows, forgetPendingImport, type ImportContentType, importKindOf, importStepOf, importUnderWay, rememberPendingImport, importKindKey } from "../model";
import { campaignImportQuery } from "../queries";

const props = defineProps<{ contentType: ImportContentType }>();

const { t } = useAppI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { can } = useCan();
const importErrorText = useImportErrorText();
const { campaign, campaignId } = useCurrentCampaign();

const kind = computed(() => importKindOf(props.contentType));
const closeTo = computed(() => ({ name: kind.value?.list ?? "campaign-overview", params: route.params }));
const importId = computed(() => (typeof route.query.import === "string" ? route.query.import : null));
const allowed = computed(() => can("importExport.import") && !!campaign.value && !campaign.value.readOnly);

const current = useCampaignQuery(
  campaignId,
  (id) => ({
    ...campaignImportQuery(id, importId.value ?? ""),
    // Realtime brings every step; this only catches up where the live channel is away.
    refetchInterval: (query: { state: { data?: CampaignImport } }) => (query.state.data && importUnderWay(query.state.data) ? 5000 : false),
  }),
  () => importId.value !== null,
);
const row = computed(() => (importId.value ? (current.data.value ?? null) : null));
const step = computed(() => importStepOf(row.value));
const steps = computed(() => [
  { id: "file", label: t("import-export.import.steps.file") },
  { id: "check", label: t("import-export.import.steps.check") },
  { id: "write", label: t("import-export.import.steps.write") },
]);

const file = ref<File | null>(null);
const sent = ref(0);
const strategy = ref<ImportStrategy>("SKIP");
const actions = ref<Record<string, ImportEntryAction>>({});

function show(next: CampaignImport | null): void {
  if (next && campaignId.value) queryClient.setQueryData(campaignImportQuery(campaignId.value, next.id).queryKey, next);
  void router.replace({ query: { ...route.query, import: next?.id } });
}

const upload = useMutation({
  mutationFn: (chosen: File) =>
    uploadCampaignImport(campaignId.value as string, props.contentType, chosen, (bytes) => {
      sent.value = bytes;
    }),
  onSuccess: (created) => {
    file.value = null;
    show(created);
  },
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
  onSettled: () => {
    sent.value = 0;
  },
});

const confirm = useMutation({
  mutationFn: () =>
    confirmCampaignImport(campaignId.value as string, importId.value as string, { strategy: strategy.value, actions: actions.value }),
  onSuccess: (confirmed) => {
    rememberPendingImport({ campaignId: campaignId.value as string, importId: confirmed.id, contentType: props.contentType });
    show(confirmed);
  },
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
});

const resume = useMutation({
  mutationFn: () => resumeCampaignImport(campaignId.value as string, importId.value as string),
  onSuccess: (resumed) => {
    rememberPendingImport({ campaignId: campaignId.value as string, importId: resumed.id, contentType: props.contentType });
    show(resumed);
  },
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
});

/** Drops the import shown (or another open one) and starts over with a file. */
const discard = useMutation({
  mutationFn: (id: string) => deleteCampaignImport(campaignId.value as string, id),
  onSuccess: (_, id) => {
    forgetPendingImport(id);
    // An update or package has no file to start over with: discarding it ends the drawer.
    const fileless = id === importId.value && (row.value?.contentType === "update" || row.value?.contentType === "package");
    if (campaignId.value) {
      queryClient.removeQueries({ queryKey: campaignImportQuery(campaignId.value, id).queryKey, exact: true });
      void queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "imports") });
    }
    if (fileless) void router.push(closeTo.value);
    else if (id === importId.value) show(null);
  },
  onError: (error) => toast.show(importErrorText(error), { tone: "danger" }),
});

// A new import starts with the default choices; a finished one needs no toast any more.
watch(importId, () => {
  strategy.value = "SKIP";
  actions.value = {};
});
watch(row, (value) => {
  if (value && (value.status === "DONE" || value.status === "FAILED")) forgetPendingImport(value.id);
});

const busy = computed(() => upload.isPending.value || confirm.isPending.value || resume.isPending.value || discard.isPending.value);
const dataset = computed(() => row.value?.preview?.dataset ?? null);
const importable = computed(() =>
  dataset.value
    ? dataset.value.created + dataset.value.updated + (strategy.value === "OVERWRITE" ? dataset.value.overwritable : 0)
    : (row.value?.preview?.entries.filter((entry) => !entry.invalid).length ?? 0),
);
/** A dataset writes over content changed or deleted here only when asked to. */
const overwrite = computed({
  get: () => strategy.value === "OVERWRITE",
  set: (value: boolean) => {
    strategy.value = value ? "OVERWRITE" : "SKIP";
  },
});
</script>

<template>
  <EditorDrawer
    :title="
      row?.contentType === 'package'
        ? t('import-export.import.packageTitle', { name: row.fileName })
        : row?.contentType === 'update'
          ? t('import-export.import.updateTitle', { name: row.fileName })
          : t('import-export.import.title', { kind: t(importKindKey(contentType)) })
    "
    :sections="[{ id: 'import', label: t('import-export.import.steps.file') }]"
    icon="aktion-import"
    :close-to="closeTo"
    width="820px"
  >
    <InfoNote
      v-if="!allowed"
      icon="ui-lock"
    >
      {{ t("import-export.import.notAllowed") }}
    </InfoNote>
    <template v-else>
      <StepIndicator
        :steps="steps"
        :current="step"
        :complete="row?.status === 'DONE'"
      />
      <InfoNote
        v-if="importId && current.isError.value"
        tone="danger"
      >
        {{ importErrorText(current.error.value) }}
      </InfoNote>
      <InfoNote
        v-else-if="row && !drawerShows(contentType, row.contentType)"
        tone="warn"
      >
        {{ t("import-export.import.otherKind", { kind: t(importKindKey(row.contentType)) }) }}
      </InfoNote>
      <ImportFileStep
        v-else-if="step === 'file'"
        v-model:file="file"
        :content-type="contentType"
        :sent-bytes="sent"
        :uploading="upload.isPending.value"
        :discarding="discard.isPending.value"
        @discard="discard.mutate($event)"
      />
      <div
        v-else-if="step === 'check' && row && row.contentType === 'dataset'"
        class="flex flex-col gap-4"
      >
        <InfoNote
          v-if="row.status === 'CHECKING'"
          icon="ui-hourglass"
        >
          {{ t("import-export.dataset.checking") }}
        </InfoNote>
        <template v-else-if="dataset">
          <DatasetSummary
            :summary="dataset"
            :written="false"
          />
          <CheckBox
            v-if="dataset.overwritable > 0"
            v-model="overwrite"
            :label="t('import-export.dataset.overwrite', { count: dataset.overwritable })"
            :description="t('import-export.dataset.overwriteHint')"
          />
          <InfoNote
            v-if="importable === 0"
            icon="ui-check-circle"
          >
            {{ t("import-export.dataset.nothing") }}
          </InfoNote>
        </template>
      </div>
      <ImportCheckStep
        v-else-if="step === 'check' && row"
        v-model:strategy="strategy"
        v-model:actions="actions"
        :row="row"
      />
      <ImportWriteStep
        v-else-if="row"
        :row="row"
      />
    </template>

    <template #footer="{ close }">
      <template v-if="!allowed || step === 'file'">
        <BaseButton
          class="shrink-0 md:min-w-36"
          :disabled="busy"
          @click="close"
        >
          {{ t("common.actions.cancel") }}
        </BaseButton>
        <BaseButton
          v-if="allowed"
          variant="primary"
          icon="ui-play"
          class="min-w-0 flex-1 md:flex-none"
          :loading="upload.isPending.value"
          :disabled="!file"
          data-track="import-export.import.check"
          @click="file && upload.mutate(file)"
        >
          {{ t("import-export.import.checkFile") }}
        </BaseButton>
      </template>
      <template v-else-if="step === 'check' && row">
        <BaseButton
          class="shrink-0 md:min-w-36"
          icon="aktion-loeschen"
          :loading="discard.isPending.value"
          :disabled="busy || row.status === 'CHECKING'"
          @click="discard.mutate(row.id)"
        >
          {{ t("import-export.import.discard") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="aktion-import"
          class="min-w-0 flex-1 md:flex-none"
          :loading="confirm.isPending.value"
          :disabled="busy || row.status !== 'CHECKED' || importable === 0"
          data-track="import-export.import.start"
          @click="confirm.mutate()"
        >
          {{ t("import-export.import.start") }}
        </BaseButton>
      </template>
      <template v-else-if="row?.status === 'PAUSED'">
        <BaseButton
          class="shrink-0 md:min-w-36"
          icon="aktion-loeschen"
          :loading="discard.isPending.value"
          :disabled="busy"
          @click="discard.mutate(row.id)"
        >
          {{ t("import-export.import.discard") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="ui-play"
          class="min-w-0 flex-1 md:ms-auto md:flex-none"
          :loading="resume.isPending.value"
          :disabled="busy"
          data-track="import-export.import.resume"
          @click="resume.mutate()"
        >
          {{ t("import-export.import.resume") }}
        </BaseButton>
      </template>
      <template v-else-if="row">
        <BaseButton
          v-if="row.status === 'FAILED'"
          class="shrink-0 md:min-w-36"
          icon="ui-refresh"
          :disabled="busy"
          @click="show(null)"
        >
          {{ t("import-export.import.otherFile") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          :icon="row.status === 'APPLYING' ? 'ui-play' : contentType === 'content' || contentType === 'dataset' ? undefined : kind?.icon"
          class="min-w-0 flex-1 md:ms-auto md:flex-none"
          @click="close"
        >
          {{
            row.status === "APPLYING"
              ? t("import-export.import.inBackground")
              : contentType === "content" || contentType === "dataset"
                ? t("common.actions.close")
                : t("import-export.import.toList", { kind: t(importKindKey(contentType)) })
          }}
        </BaseButton>
      </template>
    </template>
  </EditorDrawer>
</template>
