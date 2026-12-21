<script setup lang="ts">
/**
 * What of an import didn't work, entry by entry: those that didn't come with the content's reason,
 * and those that came with notes (a field emptied, a picture missing).
 */
import { computed } from "vue";

import { ApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

import type { CampaignImport, ImportResultEntry } from "../api";
import { useImportErrorText } from "../errors";
import { importKindKey, importProblems } from "../model";

const props = defineProps<{ row: Pick<CampaignImport, "result"> }>();

// i18n-dynamic: import-export.import.issues.*
const { t } = useAppI18n();
const importErrorText = useImportErrorText();
const failed = computed(() => importProblems(props.row).failed);
const noted = computed(() => importProblems(props.row).noted);

/** The content's reason an entry was refused, in the words the app has for that error. */
function reasonOf(entry: ImportResultEntry): string {
  if (!entry.error) return "";
  return importErrorText(
    new ApiError({ status: 409, code: entry.error.code as ApiError["code"], message: entry.error.code, details: { reason: entry.error.reason } }),
  );
}
</script>

<template>
  <div
    v-if="failed.length || noted.length"
    class="flex flex-col gap-4"
  >
    <div v-if="failed.length">
      <h4 class="mb-2 font-semibold text-heading">
        {{ t("import-export.import.failedTitle") }}
      </h4>
      <ul class="divide-y divide-line rounded-card border border-line bg-parchment-card">
        <li
          v-for="entry in failed"
          :key="entry.key"
          class="px-3 py-2"
        >
          <p class="font-semibold">
            {{ entry.name || t("import-export.import.unnamed") }}
          </p>
          <p
            v-if="entry.file"
            class="meta"
          >
            {{ t(importKindKey(entry.file)) }}
          </p>
          <p
            v-if="entry.error && !entry.issues.some(({ code }) => code === 'INVALID')"
            class="text-[0.875rem] text-danger"
          >
            {{ reasonOf(entry) }}
          </p>
          <p
            v-for="issue in entry.error ? entry.issues.filter(({ code }) => code === 'INVALID') : entry.issues"
            :key="`${issue.code}:${issue.path}`"
            class="text-[0.875rem] text-danger"
          >
            {{ t(`import-export.import.issues.${issue.code}`) }} <code class="text-ink-3">{{ issue.path }}</code>
          </p>
        </li>
      </ul>
    </div>

    <div v-if="noted.length">
      <h4 class="mb-2 font-semibold text-heading">
        {{ t("import-export.import.notedTitle") }}
      </h4>
      <ul class="divide-y divide-line rounded-card border border-line bg-parchment-card">
        <li
          v-for="entry in noted"
          :key="entry.key"
          class="px-3 py-2"
        >
          <p class="font-semibold">
            {{ entry.name || t("import-export.import.unnamed") }}
          </p>
          <p
            v-if="entry.file"
            class="meta"
          >
            {{ t(importKindKey(entry.file)) }}
          </p>
          <p
            v-for="issue in entry.issues"
            :key="`${issue.code}:${issue.path}`"
            class="text-[0.875rem] text-ink-2"
          >
            {{ t(`import-export.import.issues.${issue.code}`) }} <code class="text-ink-3">{{ issue.path }}</code>
          </p>
        </li>
      </ul>
    </div>
  </div>
</template>
