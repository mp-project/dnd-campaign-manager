<script setup lang="ts">
/**
 * The small „i“ beside an import: a dialog telling how an import file is built (one kind, several
 * kinds, or a whole campaign), how pictures come along, how storylines, scenes and canvas are
 * built, and offering the guide with the JSON structure as a ZIP file, built in the browser from `importGuide.json` (`formatPackage.ts`).
 */
import { computed, ref, shallowRef, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { reportError } from "@/core/log/reportError";
import { useToast } from "@/core/ui/toast";

import { formatPackageEntries, formatPackageName } from "../formatPackage";
import { type ImportGuide, loadImportGuide } from "../guide";
import { importKindKey } from "../model";
import { downloadBlob, zipFiles } from "../zip";
import ImportCampaignGuide from "./ImportCampaignGuide.vue";
import ImportMediaGuide from "./ImportMediaGuide.vue";

/** A kind's data file name, `content` for several kinds, `campaign` for a whole campaign. */
const props = defineProps<{ scope: string }>();

const { t } = useAppI18n();
const toast = useToast();
const edition = useCampaignEdition();
const open = ref(false);
const building = ref(false);

/** For the part on pictures; without it (not loaded) the rest of the dialog still helps. */
const guide = shallowRef<ImportGuide | null>(null);
watch(open, (isOpen) => {
  if (!isOpen || guide.value) return;
  loadImportGuide().then(
    (loaded) => (guide.value = loaded),
    (error: unknown) => reportError(error, { task: "import-export.formatPackage" }),
  );
});

const campaign = computed(() => props.scope === "campaign");
const mixed = computed(() => props.scope === "content");

async function download(): Promise<void> {
  building.value = true;
  try {
    const guide = await loadImportGuide();
    const entries = formatPackageEntries({
      guide,
      scope: props.scope,
      kindName: (contentType) => t(importKindKey(contentType)),
      edition: campaign.value || !edition.value ? null : Number(edition.value),
      t,
    });

    downloadBlob(formatPackageName(props.scope), zipFiles(entries));
  } catch (error) {
    toast.show(t("import-export.guide.loadFailed"), { tone: "danger" });
    reportError(error, { task: "import-export.formatPackage" });
  } finally {
    building.value = false;
  }
}
</script>

<template>
  <IconButton
    icon="ui-info"
    size="sm"
    :label="t('import-export.formatInfo.open')"
    data-track="import-export.formatInfo.open"
    @click="open = true"
  />
  <ModalDialog
    v-model="open"
    :title="t('import-export.formatInfo.title')"
    width="620px"
    :close-label="t('common.actions.close')"
  >
    <div class="flex flex-col gap-3">
      <p>{{ campaign ? t("import-export.formatInfo.campaign") : mixed ? t("import-export.formatInfo.mixed") : t("import-export.formatInfo.kind", { kind: t(importKindKey(scope)) }) }}</p>
      <ul class="ms-5 list-disc space-y-1">
        <li>{{ campaign ? t("import-export.formatInfo.points.lists") : t("import-export.formatInfo.points.json") }}</li>
        <li>{{ t("import-export.formatInfo.points.ids") }}</li>
        <li>{{ campaign ? t("import-export.formatInfo.points.report") : t("import-export.formatInfo.points.check") }}</li>
        <li v-if="campaign">
          {{ t("import-export.formatInfo.points.zip") }}
        </li>
      </ul>
      <section
        v-if="guide"
        class="flex flex-col gap-2"
      >
        <h3 class="dialog-heading">
          {{ t("import-export.formatInfo.mediaTitle") }}
        </h3>
        <ImportMediaGuide
          :guide="guide"
          :content-type="scope"
        />
      </section>
      <section
        v-if="guide && (campaign || mixed)"
        class="flex flex-col gap-2"
      >
        <h3 class="dialog-heading">
          {{ t("import-export.formatInfo.campaignTitle") }}
        </h3>
        <ImportCampaignGuide :guide="guide" />
      </section>
      <p v-else>
        {{ t("import-export.formatInfo.campaignOnly") }}
      </p>
      <p class="meta">
        {{ t("import-export.formatInfo.download") }}
      </p>
    </div>
    <template #footer>
      <BaseButton
        variant="primary"
        icon="ui-download"
        :loading="building"
        data-track="import-export.formatInfo.download"
        @click="download"
      >
        {{ t("import-export.formatInfo.downloadButton") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
