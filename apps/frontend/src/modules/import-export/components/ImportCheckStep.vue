<script setup lang="ts">
/**
 * Second step of an import: while the worker checks the file, a note; then what it found: counts,
 * the default for duplicates and each entry with what will happen to it (new ones can be left out,
 * a duplicate can take another choice than the default) and its notes (references not found, pictures
 * missing, values the content refuses: such an entry stays out). An update of a package the campaign
 * holds compares each entry with the version held: new, changed in the package (which fields), and
 * what was changed here since; every entry starts with the server's suggestion instead of one default,
 * and copies the new version left out are named (they stay).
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
import { historyFieldKey } from "@/modules/history/fields";

import type { CampaignImport, ImportEntryAction, ImportPreviewEntry, ImportStrategy } from "../api";
import { importKindKey } from "../model";

const props = defineProps<{ row: CampaignImport }>();
const strategy = defineModel<ImportStrategy>("strategy", { required: true });
const actions = defineModel<Record<string, ImportEntryAction>>("actions", { required: true });

// i18n-dynamic: import-export.import.issues.*
// i18n-dynamic: import-export.import.strategies.*
// i18n-dynamic: import-export.import.match.*
// i18n-dynamic: import-export.import.counts.*
// i18n-dynamic: import-export.update.counts.*, import-export.update.change.*
const { t } = useAppI18n();
const format = useFormat();
const filter = ref<"all" | "duplicates" | "notes" | "changed" | "local">("all");
/** An import of several kinds: the kind shown (empty: every one). */
const kindFilter = ref("");

const STRATEGIES = ["SKIP", "OVERWRITE", "COPY"] as const;
const entries = computed(() => props.row.preview?.entries ?? []);
/** The versions of an update (`from` null: the version held isn't known any more). */
const update = computed(() => props.row.preview?.update ?? null);
const dropped = computed(() => props.row.preview?.dropped ?? []);
const updateCounts = computed(() => ({
  added: entries.value.filter((entry) => entry.update?.change === "NEW").length,
  changed: entries.value.filter((entry) => entry.update?.change === "CHANGED").length,
  local: entries.value.filter((entry) => (entry.update?.localChanges.length ?? 0) > 0).length,
  unchanged: entries.value.filter((entry) => entry.update?.change === "UNCHANGED").length,
}));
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
      (filter.value === "duplicates"
        ? entry.status === "DUPLICATE"
        : filter.value === "notes"
          ? entry.issues.length > 0
          : filter.value === "changed"
            ? entry.update?.change === "CHANGED" || entry.update?.change === "NEW"
            : filter.value === "local"
              ? (entry.update?.localChanges.length ?? 0) > 0
              : true),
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
    entry.suggested && entry.suggested !== "CREATE"
      ? { value: "", label: t("import-export.import.entryActions.SUGGESTED", { choice: t(`import-export.import.strategies.${entry.suggested}`) }) }
      : { value: "", label: t("import-export.import.entryActions.DEFAULT", { choice: t(`import-export.import.strategies.${strategy.value}`) }) },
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
  const action = actions.value[entry.key] ?? entry.suggested ?? (entry.status === "NEW" ? "CREATE" : strategy.value);

  if (action === "SKIP") return { label: t("import-export.import.will.skip"), tone: "neutral" };
  if (action === "OVERWRITE") return { label: t("import-export.import.will.overwrite"), tone: "warn" };
  if (action === "COPY") return { label: t("import-export.import.will.copy"), tone: "ok" };
  return { label: t("import-export.import.will.create"), tone: "ok" };
}

/** The fields named as words, each once; fields the history doesn't name read as one "other". */
function fieldWords(fields: readonly { entityType: string; field: string }[]): string {
  // i18n-dynamic: history.fields.*
  return format.list([...new Set(fields.map((entry) => t(historyFieldKey(entry.entityType, entry.field) as never)))]);
}

const UPDATE_LOOK = {
  NEW: { tone: "ok", icon: "ui-plus" },
  CHANGED: { tone: "info", icon: "ui-refresh" },
  UNCHANGED: { tone: "neutral", icon: "ui-check" },
} as const;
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
      {{ row.fileName }}<template v-if="row.sizeBytes > 1"> · {{ format.bytes(row.sizeBytes) }}</template>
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

    <InfoNote
      v-if="update"
      icon="ui-refresh"
    >
      {{ update.from ? t("import-export.update.fromTo", { from: update.from, to: update.to }) : t("import-export.update.to", { to: update.to }) }}
      {{ t("import-export.update.hint") }}
    </InfoNote>
    <ul
      v-if="update"
      class="grid grid-cols-2 gap-2 md:grid-cols-4"
    >
      <li
        v-for="item in [
          { key: 'added', icon: 'ui-plus', tone: 'text-ok' },
          { key: 'changed', icon: 'ui-refresh', tone: 'text-info' },
          { key: 'local', icon: 'ui-alert', tone: 'text-warn' },
          { key: 'unchanged', icon: 'ui-check', tone: 'text-ink-3' },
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
            {{ updateCounts[item.key] }}
          </p>
          <p class="text-[0.875rem] text-ink-2">
            {{ t(`import-export.update.counts.${item.key}`) }}
          </p>
        </div>
      </li>
    </ul>

    <ul
      v-else
      class="grid grid-cols-2 gap-2 md:grid-cols-4"
    >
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
      v-if="counts.duplicates > 0 && !update"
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
            :options="
              update
                ? [
                  { value: 'all', label: t('import-export.import.filters.all') },
                  { value: 'changed', label: t('import-export.update.filters.changed') },
                  { value: 'local', label: t('import-export.update.filters.local') },
                  { value: 'notes', label: t('import-export.import.filters.notes') },
                ]
                : [
                  { value: 'all', label: t('import-export.import.filters.all') },
                  { value: 'duplicates', label: t('import-export.import.filters.duplicates') },
                  { value: 'notes', label: t('import-export.import.filters.notes') },
                ]
            "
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
            <div
              v-if="entry.update"
              class="mt-1 grid gap-0.5"
            >
              <Badge
                class="justify-self-start"
                :tone="UPDATE_LOOK[entry.update.change].tone"
                :icon="UPDATE_LOOK[entry.update.change].icon"
              >
                {{ t(`import-export.update.change.${entry.update.change}`) }}
              </Badge>
              <p
                v-if="entry.update.change === 'CHANGED'"
                class="text-[0.875rem] text-ink-2"
              >
                {{
                  entry.update.sourceFields?.length
                    ? t("import-export.update.sourceFields", { fields: fieldWords(entry.update.sourceFields.map((field) => ({ entityType: "", field }))) })
                    : t("import-export.update.sourceUnknown")
                }}
              </p>
              <p
                v-if="entry.update.localChanges.length"
                class="flex items-start gap-1.5 text-[0.875rem] text-warn"
              >
                <Icon
                  name="ui-alert"
                  :size="16"
                  class="mt-0.5 shrink-0"
                />
                <span>{{ t("import-export.update.localChanges", { fields: fieldWords(entry.update.localChanges) }) }}</span>
              </p>
            </div>
            <p
              v-else-if="entry.match"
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
    <section
      v-if="dropped.length"
      class="grid gap-1"
    >
      <h3 class="section-title">
        {{ t("import-export.update.droppedTitle") }}
      </h3>
      <p class="text-[0.9375rem] text-ink-2">
        {{ t("import-export.update.droppedHint") }}
      </p>
      <ul class="divide-y divide-line rounded-card border border-line bg-parchment-card">
        <li
          v-for="entry in dropped"
          :key="entry.assetId"
          class="flex flex-wrap items-baseline gap-x-2 px-3 py-2"
        >
          <span class="font-semibold text-heading">{{ entry.name }}</span>
          <span class="meta">{{ t(importKindKey(entry.file)) }}</span>
        </li>
      </ul>
    </section>
    <InfoNote>
      {{ t("import-export.import.leftBehind") }}
    </InfoNote>
  </div>
</template>
