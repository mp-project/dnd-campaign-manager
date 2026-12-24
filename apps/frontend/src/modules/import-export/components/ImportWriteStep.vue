<script setup lang="ts">
/**
 * Last step of an import: the worker's progress while it writes (live over realtime; it goes on
 * when the drawer closes), then the outcome per kind (created, overwritten, copied, skipped, failed),
 * the entries that failed with the content's reason and those that came with notes. A failed import
 * names why (file not readable, other version, nothing of the kind, storage, stopped). A dataset
 * shows its summary instead (`DatasetSummary`).
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";

import type { CampaignImport } from "../api";
import { importFailureKey, outcomeCounts } from "../model";
import DatasetSummary from "./DatasetSummary.vue";
import ImportProblemList from "./ImportProblemList.vue";

const props = defineProps<{ row: CampaignImport }>();

// i18n-dynamic: import-export.import.outcomes.*
const { t } = useAppI18n();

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
      v-else-if="row.status === 'PAUSED'"
      tone="warn"
      icon="ui-pause"
    >
      {{ t("import-export.import.paused") }}
    </InfoNote>

    <InfoNote
      v-else-if="row.status === 'FAILED'"
      tone="danger"
      icon="ui-alert"
    >
      {{ t(importFailureKey(row.failure)) }}
    </InfoNote>

    <template v-else-if="row.result?.dataset">
      <h3 class="section-title">
        {{ t("import-export.import.done") }}
      </h3>
      <DatasetSummary
        :summary="row.result.dataset"
        written
      />
    </template>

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

      <ImportProblemList :row="row" />
    </template>
  </div>
</template>
