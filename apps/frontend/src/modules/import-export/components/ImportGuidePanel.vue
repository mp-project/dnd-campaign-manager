<script setup lang="ts">
/**
 * Help beside an import's file: the example (the kind's part of the example adventure, or the whole
 * adventure for an import of several kinds) as a file, its fields in a dialog, and the instruction an
 * AI follows to write such a file from someone's material, with the campaign's edition filled in.
 * Everything comes from `importGuide.json`, loaded when the panel shows.
 */
import { computed, onMounted, ref, shallowRef } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useLocalizedPage } from "@/core/i18n/localizedRoutes";
import { reportError } from "@/core/log/reportError";
import { useToast } from "@/core/ui/toast";

import { downloadJson, type GuideKind, type ImportGuide, importFile, importInstruction, loadImportGuide } from "../guide";
import { importKindKey } from "../model";
import ImportFieldList from "./ImportFieldList.vue";
import ImportFormatInfo from "./ImportFormatInfo.vue";

/** `content`: an import of several kinds. */
const props = defineProps<{ contentType: string }>();

const { t } = useAppI18n();
const toast = useToast();
const edition = useCampaignEdition();
const formatPage = useLocalizedPage("import-format");
const guide = shallowRef<ImportGuide | null>(null);
const failed = ref(false);
const fieldsOpen = ref(false);
const shownKind = ref("");

const mixed = computed(() => props.contentType === "content");
const kinds = computed<GuideKind[]>(() => guide.value?.kinds.filter((kind) => mixed.value || kind.contentType === props.contentType) ?? []);
const kindName = (contentType: string) => t(importKindKey(contentType));
const shown = computed(() => kinds.value.find((kind) => kind.contentType === shownKind.value) ?? kinds.value[0]);

onMounted(async () => {
  try {
    guide.value = await loadImportGuide();
  } catch (error) {
    // Without the guide the drawer still imports; only the help is missing, and says so.
    failed.value = true;
    reportError(error, { task: "import-export.guide" });
  }
});

function downloadExample(): void {
  if (!guide.value) return;
  if (mixed.value) {
    downloadJson(t("import-export.guide.exampleFile"), guide.value.example);
    return;
  }
  const kind = kinds.value[0];

  if (kind) downloadJson(`${kind.contentType}.json`, importFile(guide.value, { [kind.contentType]: kind.example }));
}

async function copyInstruction(): Promise<void> {
  if (!guide.value) return;
  const text = importInstruction({
    guide: guide.value,
    kinds: kinds.value,
    kindName,
    edition: edition.value ? Number(edition.value) : null,
    language: t("import-export.guide.ai.language"),
    t,
  });

  try {
    await navigator.clipboard.writeText(text);
    toast.show(t("import-export.guide.copied"), { tone: "ok" });
  } catch {
    // The browser refused the clipboard (no permission, not focused): said, nothing else to do.
    toast.show(t("import-export.guide.copyFailed"), { tone: "danger" });
  }
}
</script>

<template>
  <section class="rounded-card border border-line bg-parchment-card p-3">
    <div class="flex items-center justify-between gap-2">
      <h3 class="section-title">
        {{ t("import-export.guide.title") }}
      </h3>
      <ImportFormatInfo :scope="contentType" />
    </div>
    <p class="meta mt-1">
      {{ t("import-export.guide.intro") }}
    </p>
    <p
      v-if="failed"
      class="mt-2 text-[0.875rem] text-danger"
      role="alert"
    >
      {{ t("import-export.guide.loadFailed") }}
    </p>
    <div
      v-else-if="!guide"
      class="mt-3 flex flex-wrap gap-2"
      aria-busy="true"
    >
      <Skeleton
        v-for="index in 3"
        :key="index"
        shape="chip"
        width="11rem"
        height="2.25rem"
      />
    </div>
    <template v-else>
      <div class="mt-3 flex flex-wrap gap-2">
        <BaseButton
          size="sm"
          icon="ui-download"
          data-track="import-export.guide.example"
          @click="downloadExample"
        >
          {{ mixed ? t("import-export.guide.example") : t("import-export.guide.exampleKind", { kind: kindName(contentType) }) }}
        </BaseButton>
        <BaseButton
          size="sm"
          icon="aktion-ansehen"
          data-track="import-export.guide.fields"
          @click="fieldsOpen = true"
        >
          {{ t("import-export.guide.fields") }}
        </BaseButton>
        <BaseButton
          size="sm"
          icon="ui-sparkle"
          data-track="import-export.guide.copyAi"
          @click="copyInstruction"
        >
          {{ t("import-export.guide.copyAi") }}
        </BaseButton>
      </div>
      <p class="meta mt-2">
        {{ t("import-export.guide.copyAiHint") }}
      </p>
      <p
        v-if="!mixed"
        class="meta mt-1"
      >
        {{ t("import-export.guide.copyAiMixed") }}
      </p>
      <BaseButton
        variant="ghost"
        size="sm"
        icon="orig-info"
        class="mt-1 -ms-2"
        :to="formatPage"
        target="_blank"
        data-track="import-export.guide.more"
      >
        {{ t("import-export.guide.more") }}
      </BaseButton>
    </template>

    <ModalDialog
      v-model="fieldsOpen"
      :title="t('import-export.guide.title')"
      width="760px"
      :close-label="t('common.actions.close')"
    >
      <div
        v-if="guide && shown"
        class="flex flex-col gap-4"
      >
        <FormField
          v-if="kinds.length > 1"
          v-slot="field"
          :label="t('import-export.import.kind')"
        >
          <SelectInput
            :id="field.id"
            :model-value="shown.contentType"
            :options="kinds.map((kind) => ({ value: kind.contentType, label: kindName(kind.contentType) }))"
            @update:model-value="shownKind = String($event)"
          />
        </FormField>
        <ImportFieldList
          :guide="guide"
          :kind="shown"
          :kind-name="kindName(shown.contentType)"
        />
      </div>
    </ModalDialog>
  </section>
</template>
