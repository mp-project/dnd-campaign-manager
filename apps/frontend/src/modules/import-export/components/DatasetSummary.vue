<script setup lang="ts">
/**
 * What a dataset brought into official content does (the check, `written` false) or did (the
 * write): counts of new, written again, unchanged, kept and refused entries, then by name the
 * content kept because it was changed, archived or deleted here (with the fields changed), the
 * refused entries with their reason and those written with something missing. Lists the server
 * cut short say how many more there are.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";
import { useAppI18n } from "@/core/i18n";

import type { DatasetSummary } from "../api";
import { importKindKey } from "../model";

const props = defineProps<{ summary: DatasetSummary; written: boolean }>();

// i18n-dynamic: import-export.dataset.counts.*
// i18n-dynamic: import-export.dataset.reasons.*
// i18n-dynamic: import-export.import.issues.*
const { t } = useAppI18n();

const tiles = computed(() => {
  const all: { key: "created" | "updated" | "unchanged" | "kept" | "failed"; value: number; icon: IconName; tone: string }[] = [
    { key: "created", value: props.summary.created, icon: "ui-check-circle", tone: "text-ok" },
    { key: "updated", value: props.summary.updated, icon: "aktion-bearbeiten", tone: "text-warn" },
    { key: "unchanged", value: props.summary.unchanged, icon: "ui-check", tone: "text-ink-3" },
    { key: "kept", value: props.summary.kept.total, icon: "ui-lock", tone: "text-ink-3" },
    { key: "failed", value: props.summary.failed.total, icon: "ui-alert", tone: "text-danger" },
  ];

  return all.filter((tile) => tile.value > 0 || (tile.key === "created" && !props.written));
});

const label = (entry: { file: string; name: string }) => `${entry.name} · ${t(importKindKey(entry.file))}`;
</script>

<template>
  <div class="flex flex-col gap-4">
    <ul class="grid grid-cols-2 gap-2 md:grid-cols-3">
      <li
        v-for="tile in tiles"
        :key="tile.key"
        class="flex items-center gap-2.5 rounded-card border border-line bg-parchment-card p-2.5"
      >
        <Icon
          :name="tile.icon"
          :size="22"
          :class="tile.tone"
          class="shrink-0"
        />
        <div>
          <p class="num text-[1.125rem] leading-none font-semibold text-heading">
            {{ tile.value }}
          </p>
          <p class="text-[0.875rem] text-ink-2">
            {{ t(`import-export.dataset.counts.${tile.key}`) }}
          </p>
        </div>
      </li>
    </ul>
    <p
      v-if="summary.mediaFiles > 0"
      class="meta"
    >
      {{ written ? t("import-export.import.picturesStored", summary.mediaFiles) : t("import-export.dataset.picturesComing", summary.mediaFiles) }}
    </p>

    <section
      v-if="summary.kept.total > 0"
      class="flex flex-col gap-2"
    >
      <h3 class="section-title">
        {{ t("import-export.dataset.keptTitle") }}
      </h3>
      <p class="meta">
        {{ t("import-export.dataset.keptHint") }}
      </p>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="(entry, index) in summary.kept.entries"
          :key="`${entry.file}-${entry.name}-${index}`"
          class="py-2"
        >
          <p class="font-semibold text-heading">
            {{ label(entry) }}
          </p>
          <p class="meta">
            {{ t(`import-export.dataset.reasons.${entry.reason}`) }}<template v-if="entry.fields.length">
              · {{ entry.fields.join(", ") }}
            </template>
          </p>
        </li>
      </ul>
      <p
        v-if="summary.kept.total > summary.kept.entries.length"
        class="meta"
      >
        {{ t("import-export.dataset.more", { count: summary.kept.total - summary.kept.entries.length }) }}
      </p>
    </section>

    <section
      v-if="summary.failed.total > 0"
      class="flex flex-col gap-2"
    >
      <h3 class="section-title">
        {{ t("import-export.dataset.failedTitle") }}
      </h3>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="(entry, index) in summary.failed.entries"
          :key="`${entry.file}-${entry.name}-${index}`"
          class="py-2"
        >
          <p class="font-semibold text-heading">
            {{ label(entry) }}
          </p>
          <p class="meta">
            {{ [entry.error, ...entry.issues.map((issue) => `${t(`import-export.import.issues.${issue.code}`)} ${issue.path}`)].join(" · ") }}
          </p>
        </li>
      </ul>
      <p
        v-if="summary.failed.total > summary.failed.entries.length"
        class="meta"
      >
        {{ t("import-export.dataset.more", { count: summary.failed.total - summary.failed.entries.length }) }}
      </p>
    </section>

    <section
      v-if="summary.notes.total > 0"
      class="flex flex-col gap-2"
    >
      <h3 class="section-title">
        {{ t("import-export.dataset.notesTitle") }}
      </h3>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="(entry, index) in summary.notes.entries"
          :key="`${entry.file}-${entry.name}-${index}`"
          class="py-2"
        >
          <p class="font-semibold text-heading">
            {{ label(entry) }}
          </p>
          <p class="meta">
            {{ entry.issues.map((issue) => `${t(`import-export.import.issues.${issue.code}`)} ${issue.path}`).join(" · ") }}
          </p>
        </li>
      </ul>
      <p
        v-if="summary.notes.total > summary.notes.entries.length"
        class="meta"
      >
        {{ t("import-export.dataset.more", { count: summary.notes.total - summary.notes.entries.length }) }}
      </p>
    </section>
  </div>
</template>
