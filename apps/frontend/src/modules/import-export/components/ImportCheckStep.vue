<script setup lang="ts">
/**
 * Second step of an import: while the worker checks the file, a note; then what it found: counts,
 * the default for duplicates and each entry with what will happen to it (new ones can be left out,
 * a duplicate can take another choice than the default) and its notes (references not found, pictures
 * missing, values the content refuses: such an entry stays out).
 */
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { CampaignImport, ImportEntryAction, ImportPreviewEntry, ImportStrategy } from "../api";
import { importKindKey } from "../model";

const props = defineProps<{ row: CampaignImport }>();
const strategy = defineModel<ImportStrategy>("strategy", { required: true });
const actions = defineModel<Record<string, ImportEntryAction>>("actions", { required: true });

// i18n-dynamic: import-export.import.issues.*
// i18n-dynamic: import-export.import.strategies.*
// i18n-dynamic: import-export.import.match.*
// i18n-dynamic: import-export.import.counts.*
const { t } = useAppI18n();
const format = useFormat();
const filter = ref<"all" | "duplicates" | "notes">("all");
/** An import of several kinds: the kind shown (empty: every one). */
const kindFilter = ref("");

const STRATEGIES = ["SKIP", "OVERWRITE", "COPY"] as const;
const entries = computed(() => props.row.preview?.entries ?? []);
const counts = computed(() => ({
  fresh: entries.value.filter((entry) => entry.status === "NEW" && !entry.invalid).length,
  duplicates: entries.value.filter((entry) => entry.status === "DUPLICATE" && !entry.invalid).length,
  notes: entries.value.filter((entry) => entry.issues.length > 0).length,
  invalid: entries.value.filter((entry) => entry.invalid).length,
}));
const kinds = computed(() => [...new Set(entries.value.flatMap((entry) => (entry.file ? [entry.file] : [])))]);
const kindOptions = computed(() => [
  { value: "", label: t("import-export.import.allKinds") },
  ...kinds.value.map((file) => ({ value: file, label: t(importKindKey(file)) })),
]);
const shown = computed(() =>
  entries.value.filter(
    (entry) =>
      (kindFilter.value === "" || entry.file === kindFilter.value) &&
      (filter.value === "duplicates" ? entry.status === "DUPLICATE" : filter.value === "notes" ? entry.issues.length > 0 : true),
  ),
);
const strategyOptions = computed(() => STRATEGIES.map((value) => ({ value, label: t(`import-export.import.strategies.${value}`) })));

/** The choices of an entry: a new one is created or left out, a duplicate follows the default or not. */
function optionsOf(entry: ImportPreviewEntry) {
  if (entry.status === "NEW") {
    return [
      { value: "CREATE", label: t("import-export.import.entryActions.CREATE") },
      { value: "SKIP", label: t("import-export.import.entryActions.LEAVE_OUT") },
    ];
  }
  return [
    { value: "", label: t("import-export.import.entryActions.DEFAULT", { choice: t(`import-export.import.strategies.${strategy.value}`) }) },
    ...STRATEGIES.map((value) => ({ value, label: t(`import-export.import.strategies.${value}`) })),
  ];
}

function choiceOf(entry: ImportPreviewEntry): string {
  return actions.value[entry.key] ?? (entry.status === "NEW" ? "CREATE" : "");
}

function choose(entry: ImportPreviewEntry, value: string): void {
  // The default needs no word of its own: an entry without choice follows it.
  const rest = Object.fromEntries(Object.entries(actions.value).filter(([key]) => key !== entry.key));

  actions.value = value === "" || (entry.status === "NEW" && value === "CREATE") ? rest : { ...rest, [entry.key]: value as ImportEntryAction };
}

/** What happens to an entry with the choices made now. */
function outcomeOf(entry: ImportPreviewEntry): { label: string; tone: "ok" | "warn" | "neutral" | "danger" } {
  if (entry.invalid) return { label: t("import-export.import.will.invalid"), tone: "danger" };
  const action = actions.value[entry.key] ?? (entry.status === "NEW" ? "CREATE" : strategy.value);

  if (action === "SKIP") return { label: t("import-export.import.will.skip"), tone: "neutral" };
  if (action === "OVERWRITE") return { label: t("import-export.import.will.overwrite"), tone: "warn" };
  if (action === "COPY") return { label: t("import-export.import.will.copy"), tone: "ok" };
  return { label: t("import-export.import.will.create"), tone: "ok" };
}
</script>

<template>
  <div
    v-if="row.status === 'CHECKING'"
    class="flex flex-col items-center gap-3 py-10 text-center"
    aria-live="polite"
  >
    <Icon
      name="ui-hourglass"
      :size="40"
      class="text-earth"
    />
    <p class="font-semibold">
      {{ t("import-export.import.checking") }}
    </p>
    <p class="meta">
      {{ row.fileName }} · {{ format.bytes(row.sizeBytes) }}
    </p>
  </div>

  <div
    v-else
    class="flex flex-col gap-4"
  >
    <div class="flex items-center gap-3 rounded-card border border-line bg-parchment-card p-3">
      <Icon
        name="ui-file"
        :size="28"
        class="shrink-0"
      />
      <div class="min-w-0 flex-1">
        <p class="truncate font-semibold">
          {{ row.fileName }}
        </p>
        <p class="meta num">
          {{ t("import-export.import.entries", entries.length) }}<template v-if="(row.preview?.mediaFiles ?? 0) > 0">
            · {{ t("import-export.import.pictures", row.preview?.mediaFiles ?? 0, { size: format.bytes(row.preview?.mediaBytes ?? 0) }) }}
          </template>
        </p>
      </div>
      <Badge
        tone="ok"
        icon="ui-check"
      >
        {{ t("import-export.import.checked") }}
      </Badge>
    </div>

    <ul class="grid grid-cols-2 gap-2 md:grid-cols-4">
      <li
        v-for="item in [
          { key: 'fresh', icon: 'ui-check-circle', tone: 'text-ok' },
          { key: 'duplicates', icon: 'ui-link', tone: 'text-warn' },
          { key: 'notes', icon: 'ui-alert', tone: 'text-warn' },
          { key: 'invalid', icon: 'aktion-schliessen', tone: 'text-danger' },
        ] as const"
        :key="item.key"
        class="flex items-center gap-2.5 rounded-card border border-line bg-parchment-card p-2.5"
      >
        <Icon
          :name="item.icon"
          :size="22"
          :class="item.tone"
          class="shrink-0"
        />
        <div>
          <p class="num text-[1.125rem] leading-none font-semibold text-heading">
            {{ counts[item.key] }}
          </p>
          <p class="text-[0.875rem] text-ink-2">
            {{ t(`import-export.import.counts.${item.key}`) }}
          </p>
        </div>
      </li>
    </ul>

    <FormField
      v-if="counts.duplicates > 0"
      v-slot="field"
      :label="t('import-export.import.strategy')"
      :hint="t('import-export.import.strategyHint')"
    >
      <SelectInput
        :id="field.id"
        v-model="strategy"
        :options="strategyOptions"
        :aria-describedby="field.describedby"
      />
    </FormField>

    <div>
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 class="section-title">
          {{ t("import-export.import.entriesTitle") }}
        </h3>
        <div class="flex flex-wrap items-center gap-2">
          <SelectInput
            v-if="kinds.length > 1"
            v-model="kindFilter"
            :options="kindOptions"
            :aria-label="t('import-export.import.kind')"
            class="w-48"
          />
          <SegmentedControl
            v-model="filter"
            :label="t('import-export.import.filter')"
            :options="[
              { value: 'all', label: t('import-export.import.filters.all') },
              { value: 'duplicates', label: t('import-export.import.filters.duplicates') },
              { value: 'notes', label: t('import-export.import.filters.notes') },
            ]"
          />
        </div>
      </div>
      <p
        v-if="shown.length === 0"
        class="meta py-3"
      >
        {{ t("import-export.import.noneShown") }}
      </p>
      <ul
        v-else
        class="divide-y divide-line rounded-card border border-line bg-parchment-card"
      >
        <li
          v-for="entry in shown"
          :key="entry.key"
          class="flex flex-wrap items-start gap-3 px-3 py-2.5"
        >
          <div class="min-w-0 flex-1 basis-56">
            <p class="font-semibold break-words text-heading">
              {{ entry.name || t("import-export.import.unnamed") }}
            </p>
            <p
              v-if="entry.file"
              class="meta"
            >
              {{ t(importKindKey(entry.file)) }}
            </p>
            <p
              v-if="entry.match"
              class="meta"
            >
              {{ t(`import-export.import.match.${entry.match.by}`, { name: entry.match.name }) }}
            </p>
            <p
              v-if="entry.mediaFiles > 0"
              class="meta"
            >
              {{ t("import-export.import.pictures", entry.mediaFiles, { size: format.bytes(entry.mediaBytes) }) }}
            </p>
            <ul
              v-if="entry.issues.length"
              class="mt-1 flex flex-col gap-0.5"
            >
              <li
                v-for="issue in entry.issues"
                :key="`${issue.code}:${issue.path}`"
                class="flex items-start gap-1.5 text-[0.875rem]"
                :class="issue.code === 'INVALID' ? 'text-danger' : 'text-ink-2'"
              >
                <Icon
                  name="ui-alert"
                  :size="16"
                  class="mt-0.5 shrink-0"
                />
                <span>{{ t(`import-export.import.issues.${issue.code}`) }} <code class="text-ink-3">{{ issue.path }}</code></span>
              </li>
            </ul>
          </div>
          <div class="flex shrink-0 flex-col items-end gap-1.5">
            <Badge :tone="outcomeOf(entry).tone">
              {{ outcomeOf(entry).label }}
            </Badge>
            <SelectInput
              v-if="!entry.invalid"
              :model-value="choiceOf(entry)"
              :options="optionsOf(entry)"
              :aria-label="t('import-export.import.entryChoice', { name: entry.name })"
              class="w-64 max-w-full"
              @update:model-value="choose(entry, String($event))"
            />
          </div>
        </li>
      </ul>
    </div>
    <InfoNote>
      {{ t("import-export.import.leftBehind") }}
    </InfoNote>
  </div>
</template>
