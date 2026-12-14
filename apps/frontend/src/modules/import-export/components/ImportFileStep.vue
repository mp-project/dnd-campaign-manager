<script setup lang="ts">
/**
 * First step of an import: the file (an export's ZIP or a filled-in JSON template, dropped or
 * chosen), the template of the kind to download, and an import of the campaign that is still open
 * (only one at a time), which can be opened or dropped from here.
 */
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import IconButton from "@/components/base/IconButton.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";

import { downloadImportTemplate } from "../api";
import { useImportErrorText } from "../errors";
import { type ImportContentType, importKindOf, importUnderWay, importKindKey } from "../model";
import { campaignImportsQuery } from "../queries";

const props = defineProps<{ contentType: ImportContentType; sentBytes: number; uploading: boolean; discarding: boolean }>();
const emit = defineEmits<{ discard: [importId: string] }>();
const file = defineModel<File | null>("file", { required: true });

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const route = useRoute();
const importErrorText = useImportErrorText();
const { campaignId } = useCurrentCampaign();
const imports = useCampaignQuery(campaignId, campaignImportsQuery);
const input = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const downloading = ref(false);
const refused = ref(false);

/** The campaign's import that isn't finished: it holds the campaign until written or dropped. */
const open = computed(() => imports.data.value?.find((row) => row.status !== "DONE" && row.status !== "FAILED") ?? null);
const openKind = computed(() => (open.value ? importKindOf(open.value.contentType) : undefined));

function take(chosen: File | null | undefined): void {
  if (!chosen) return;
  const name = chosen.name.toLowerCase();

  refused.value = !name.endsWith(".zip") && !name.endsWith(".json");
  file.value = refused.value ? null : chosen;
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  take(event.dataTransfer?.files[0]);
}

async function template(): Promise<void> {
  if (!campaignId.value) return;
  downloading.value = true;
  try {
    await downloadImportTemplate(campaignId.value, props.contentType);
  } catch (error) {
    toast.show(importErrorText(error), { tone: "danger" });
  } finally {
    downloading.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <InfoNote
      v-if="open"
      tone="warn"
    >
      <p>
        {{ t("import-export.import.openOne", { file: open.fileName, kind: t(importKindKey(open.contentType)) }) }}
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        <BaseButton
          v-if="openKind"
          size="sm"
          icon="aktion-ansehen"
          :to="{ name: `${openKind.list}-import`, params: route.params, query: { import: open.id } }"
        >
          {{ t("import-export.import.openIt") }}
        </BaseButton>
        <BaseButton
          v-if="!importUnderWay(open)"
          size="sm"
          icon="aktion-loeschen"
          :loading="discarding"
          @click="emit('discard', open.id)"
        >
          {{ t("import-export.import.discard") }}
        </BaseButton>
      </div>
    </InfoNote>

    <p class="text-ink-2">
      {{ t("import-export.import.intro", { kind: t(importKindKey(contentType)) }) }}
    </p>

    <button
      type="button"
      class="flex w-full flex-col items-center gap-1 rounded-card border border-dashed border-gold p-5 text-center transition-colors"
      :class="dragging ? 'bg-parchment-sunk' : 'bg-parchment-card/60 hover:bg-parchment-sunk'"
      :disabled="uploading"
      data-track="import-export.import.choose"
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
      <span class="meta">{{ t("import-export.import.formats") }}</span>
    </button>
    <input
      ref="input"
      type="file"
      accept=".zip,.json,application/zip,application/json"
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
      />{{ t("import-export.import.wrongType") }}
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
          v-if="uploading"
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
        :disabled="uploading"
        @click="file = null"
      />
    </div>

    <div>
      <BaseButton
        variant="ghost"
        icon="ui-download"
        :loading="downloading"
        data-track="import-export.import.template"
        @click="template"
      >
        {{ t("import-export.import.template", { kind: t(importKindKey(contentType)) }) }}
      </BaseButton>
      <p class="meta mt-1">
        {{ t("import-export.import.templateHint") }}
      </p>
    </div>
    <InfoNote>
      {{ t("import-export.import.checkedFirst") }}
    </InfoNote>
  </div>
</template>
