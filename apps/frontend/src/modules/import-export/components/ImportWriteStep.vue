<script setup lang="ts">
/**
 * Last step of an import: the worker's progress while it writes (live over realtime; it goes on
 * when the drawer closes), then the outcome per kind (created, overwritten, copied, skipped, failed),
 * the entries that failed with the content's reason and those that came with notes. A failed import
 * names why (file not readable, other version, nothing of the kind, storage, stopped).
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import InfoNote from "@/components/page/InfoNote.vue";
import { ApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

import type { CampaignImport, ImportResultEntry } from "../api";
import { useImportErrorText } from "../errors";
import { importKindKey, outcomeCounts } from "../model";

const props = defineProps<{ row: CampaignImport }>();

// i18n-dynamic: import-export.import.outcomes.*
// i18n-dynamic: import-export.import.failure.*
// i18n-dynamic: import-export.import.issues.*
const { t } = useAppI18n();
const importErrorText = useImportErrorText();

const FAILURES = ["format", "version", "empty", "ids", "tooLarge", "storage", "unexpected", "stale", "interrupted"] as const;
const OUTCOMES: { key: "CREATED" | "UPDATED" | "COPIED" | "SKIPPED" | "FAILED"; icon: IconName; tone: string }[] = [
  { key: "CREATED", icon: "ui-check-circle", tone: "text-ok" },
  { key: "UPDATED", icon: "aktion-bearbeiten", tone: "text-warn" },
  { key: "COPIED", icon: "ui-link", tone: "text-ok" },
  { key: "SKIPPED", icon: "ui-hourglass", tone: "text-ink-3" },
  { key: "FAILED", icon: "ui-alert", tone: "text-danger" },
];

const share = computed(() => (props.row.progress.total > 0 ? Math.min(1, props.row.progress.done / props.row.progress.total) : 0));
const counts = computed(() => outcomeCounts(props.row));
const shownOutcomes = computed(() => OUTCOMES.filter((outcome) => (counts.value[outcome.key] ?? 0) > 0));
const WRITTEN = new Set(["CREATED", "UPDATED", "COPIED"]);
/** Entries that didn't come: refused by the content, or left out because the file's values don't fit. */
const failed = computed(
  () =>
    props.row.result?.entries.filter(
      (entry) => entry.outcome === "FAILED" || (entry.outcome === "SKIPPED" && entry.issues.some((issue) => issue.code === "INVALID")),
    ) ?? [],
);
/** Entries that came, but with a field emptied or a picture missing. */
const noted = computed(() => props.row.result?.entries.filter((entry) => WRITTEN.has(entry.outcome) && entry.issues.length > 0) ?? []);
const failureKey = computed(() => {
  const known = FAILURES.find((failure) => failure === props.row.failure) ?? "unexpected";
  return `import-export.import.failure.${known}` as const;
});

/** The content's reason an entry was refused, in the words the app has for that error. */
function reasonOf(entry: ImportResultEntry): string {
  if (!entry.error) return "";
  return importErrorText(
    new ApiError({ status: 409, code: entry.error.code as ApiError["code"], message: entry.error.code, details: { reason: entry.error.reason } }),
  );
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center gap-3 rounded-card border border-line bg-parchment-card p-3">
      <Icon
        name="ui-file"
        :size="28"
        class="shrink-0"
      />
      <p class="min-w-0 flex-1 truncate font-semibold">
        {{ row.fileName }}
      </p>
    </div>

    <template v-if="row.status === 'APPLYING'">
      <h3 class="section-title">
        {{ t("import-export.import.writing") }}
      </h3>
      <div class="flex items-center gap-3">
        <div
          class="h-3 flex-1 overflow-hidden rounded-full bg-parchment-sunk"
          role="progressbar"
          :aria-valuenow="Math.round(share * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="t('import-export.import.writing')"
        >
          <div
            class="h-full rounded-full bg-gold transition-[width] duration-500"
            :style="{ width: `${share * 100}%` }"
          />
        </div>
        <span class="num w-12 text-right">{{ Math.round(share * 100) }} %</span>
      </div>
      <p
        class="meta"
        aria-live="polite"
      >
        {{ row.progress.total > 0 ? t("import-export.import.progress", { done: row.progress.done, total: row.progress.total }) : t("import-export.list.waiting") }}
      </p>
      <InfoNote>
        {{ t("import-export.import.runsOn") }}
      </InfoNote>
    </template>

    <InfoNote
      v-else-if="row.status === 'FAILED'"
      tone="danger"
      icon="ui-alert"
    >
      {{ t(failureKey) }}
    </InfoNote>

    <template v-else>
      <h3 class="section-title">
        {{ t("import-export.import.done") }}
      </h3>
      <ul class="grid grid-cols-2 gap-2 md:grid-cols-3">
        <li
          v-for="outcome in shownOutcomes"
          :key="outcome.key"
          class="flex items-center gap-2.5 rounded-card border border-line bg-parchment-card p-2.5"
        >
          <Icon
            :name="outcome.icon"
            :size="22"
            :class="outcome.tone"
            class="shrink-0"
          />
          <div>
            <p class="num text-[1.125rem] leading-none font-semibold text-heading">
              {{ counts[outcome.key] }}
            </p>
            <p class="text-[0.875rem] text-ink-2">
              {{ t(`import-export.import.outcomes.${outcome.key}`) }}
            </p>
          </div>
        </li>
      </ul>
      <p
        v-if="(row.result?.mediaFiles ?? 0) > 0"
        class="meta"
      >
        {{ t("import-export.import.picturesStored", row.result?.mediaFiles ?? 0) }}
      </p>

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
              v-if="entry.error"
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
    </template>
  </div>
</template>
