<script setup lang="ts">
/**
 * What went wrong with an import, over whatever page is open (`openImportDetails`, from the toast at
 * its end and from the list of imports): why all of it failed, else the entries that didn't come or
 * came with notes.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import { importDetails } from "../importDetails";
import { importFailureKey, importProblems } from "../model";
import ImportProblemList from "./ImportProblemList.vue";

const { t } = useAppI18n();
const name = computed(() => importDetails.value?.options?.campaign?.name ?? importDetails.value?.fileName ?? "");
const problems = computed(() => (importDetails.value ? importProblems(importDetails.value) : { failed: [], noted: [] }));

function close(): void {
  importDetails.value = null;
}
</script>

<template>
  <ModalDialog
    :model-value="importDetails !== null"
    :title="t('import-export.details.title', { name })"
    width="720px"
    sticky-footer
    @update:model-value="(open: boolean) => !open && close()"
  >
    <template v-if="importDetails">
      <InfoNote
        v-if="importDetails.status === 'FAILED'"
        tone="danger"
        icon="ui-alert"
      >
        {{ t(importFailureKey(importDetails.failure)) }}
      </InfoNote>
      <p
        v-else
        class="mb-4"
      >
        {{ t("import-export.details.summary", { failed: problems.failed.length, noted: problems.noted.length }) }}
      </p>
      <ImportProblemList :row="importDetails" />
    </template>
    <template #footer>
      <BaseButton
        variant="primary"
        @click="close"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
