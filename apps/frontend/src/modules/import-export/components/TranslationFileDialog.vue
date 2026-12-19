<script setup lang="ts">
/**
 * Translations as a file (`openTranslationFile`): export writes every original text beside its
 * translation, import brings a filled-in file back to content that is there already. An import is
 * checked first (nothing written): what is new, changed, not found, and texts whose original changed
 * since. Both run in portions from here, so the dialog stays open until they end.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, ref, shallowRef } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { settingsQuery } from "@/modules/campaign-settings/queries";

import { getContentTranslation, type ImportedTranslationResult } from "../api";
import { downloadJson } from "../guide";
import {
  bringTranslations,
  entryFor,
  MAX_TRANSLATION_FILE_BYTES,
  parseTranslationFile,
  type ParsedTranslationFile,
  readContentTranslations,
  translationFileOf,
  type TranslationFileProblem,
} from "../translationFile";
import type { TranslationFileRequest } from "../translationFileRequest";

const props = defineProps<{ request: TranslationFileRequest }>();
const emit = defineEmits<{ close: [] }>();

const SHOWN_ENTRIES = 100;
const STATUS_TONES = { NEW: "ok", CHANGED: "gold", UNCHANGED: "neutral", UNMATCHED: "warn", REFUSED: "warn" } as const;
const ISSUES = ["OUTDATED", "UNKNOWN_TEXT", "TOO_LONG"] as const;

// i18n-dynamic: common.contentLanguage.names.*, import-export.translations.status.*, import-export.translations.reasons.*
// i18n-dynamic: import-export.translations.issues.*, import-export.translations.problems.*
const { t } = useAppI18n();
const toast = useToast();
const errorText = useErrorText();
const queryClient = useQueryClient();
const settings = useCampaignQuery(() => props.request.campaignId, settingsQuery);
const nameOf = (value: ContentLanguage) => t(`common.contentLanguage.names.${value}`);

const mode = ref(props.request.mode);
const chosenLanguage = ref<ContentLanguage | null>(props.request.language ?? null);
const language = computed({
  get: () => chosenLanguage.value ?? CONTENT_LANGUAGES.find((candidate) => candidate !== (settings.data.value?.contentFilter.language ?? "de")) ?? "en",
  set: (value: ContentLanguage) => (chosenLanguage.value = value),
});
const onlyMissing = ref(false);
const outdated = ref(false);
const failure = ref("");
/** What runs and how far it got; `total` is unknown while reading. */
const running = shallowRef<{ step: "export" | "check" | "apply"; done: number; total: number } | null>(null);
const stop = new AbortController();
onBeforeUnmount(() => stop.abort());

const title = computed(() =>
  props.request.asset ? t("import-export.translations.titleOf", { name: props.request.asset.title }) : t("import-export.translations.title"),
);

async function run(step: "export" | "check" | "apply", total: number, work: (progress: (done: number) => void) => Promise<void>): Promise<void> {
  failure.value = "";
  running.value = { step, done: 0, total };
  try {
    await work((done) => (running.value = { step, done, total }));
  } catch (error) {
    failure.value = step === "apply" ? t("import-export.translations.failed", { reason: errorText(error) }) : errorText(error);
  } finally {
    running.value = null;
  }
}

const exportFile = () =>
  run("export", 0, async (progress) => {
    const { campaignId, asset, assetType } = props.request;
    const contents = asset
      ? [await getContentTranslation(campaignId, asset.id, language.value)]
      : await readContentTranslations(campaignId, language.value, { ...(assetType ? { assetType } : {}), progress, signal: stop.signal });
    if (stop.signal.aborted) return;
    const file = translationFileOf(contents, {
      language: language.value,
      onlyMissing: onlyMissing.value,
      instructions: t("import-export.translations.instructions", { language: nameOf(language.value) }),
    });

    if (file.entries.length === 0) {
      failure.value = t("import-export.translations.nothing");
      return;
    }
    const kind = (asset?.assetType ?? assetType)?.toLowerCase().replaceAll("_", "-");
    downloadJson([t("import-export.translations.fileName"), ...(kind ? [kind] : []), `${language.value}.json`].join("-"), file);
    toast.show(t("import-export.translations.saved", file.entries.length));
  });

const input = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const file = shallowRef<(ParsedTranslationFile & { name: string }) | null>(null);
const results = shallowRef<ImportedTranslationResult[] | null>(null);
const filter = ref<"all" | "changes" | "notes">("all");

const refuse = (problem: TranslationFileProblem | "tooLarge" | "otherContent") => (failure.value = t(`import-export.translations.problems.${problem}`));

async function take(chosen: File | null | undefined): Promise<void> {
  if (!chosen || running.value) return;
  reset();
  if (chosen.size > MAX_TRANSLATION_FILE_BYTES) return void refuse("tooLarge");
  const parsed = parseTranslationFile(await chosen.text());
  if (typeof parsed === "string") return void refuse(parsed);
  const { asset } = props.request;
  const own = asset ? entryFor(parsed.entries, asset) : null;
  if (asset && !own) return void refuse("otherContent");

  file.value = { ...parsed, entries: own ? [own] : parsed.entries, unreadable: asset ? 0 : parsed.unreadable, name: chosen.name };
  await check();
}

function reset(): void {
  file.value = null;
  results.value = null;
  failure.value = "";
  outdated.value = false;
  filter.value = "all";
}

async function check(): Promise<void> {
  const current = file.value;
  if (!current) return;
  await run("check", current.entries.length, async (progress) => {
    const answer = await bringTranslations(props.request.campaignId, current, { apply: false, outdated: outdated.value, progress, signal: stop.signal });
    results.value = answer;
  });
}

async function apply(): Promise<void> {
  const current = file.value;
  const entries = current?.entries.filter((_entry, index) => (results.value?.[index]?.changed ?? 0) > 0) ?? [];
  if (!current || entries.length === 0) return;
  await run("apply", entries.length, async (progress) => {
    try {
      const answer = await bringTranslations(props.request.campaignId, { ...current, entries }, { apply: true, outdated: outdated.value, progress, signal: stop.signal });
      const refused = answer.filter((entry) => entry.status === "REFUSED" || entry.status === "UNMATCHED");
      toast.show(t("import-export.translations.done", answer.filter((entry) => entry.status === "NEW" || entry.status === "CHANGED").length));
      if (refused.length === 0) return void emit("close");
      file.value = { ...current, entries: entries.filter((_entry, index) => refused.includes(answer[index]!)) };
      results.value = refused;
    } finally {
      void queryClient.invalidateQueries({ queryKey: campaignKey(props.request.campaignId) });
    }
  });
}

const hasNotes = (entry: ImportedTranslationResult) => entry.issues.length > 0 || entry.status === "UNMATCHED" || entry.status === "REFUSED";
const counts = computed(() => {
  const by = { NEW: 0, CHANGED: 0, UNCHANGED: 0, UNMATCHED: 0, REFUSED: 0 };
  for (const entry of results.value ?? []) by[entry.status] += 1;
  return by;
});
const changing = computed(() => counts.value.NEW + counts.value.CHANGED);
const anyOutdated = computed(() => results.value?.some((entry) => entry.issues.some((issue) => issue.code === "OUTDATED")) ?? false);
const filtered = computed(() =>
  (results.value ?? []).filter((entry) => filter.value === "all" || (filter.value === "changes" ? entry.changed > 0 : hasNotes(entry))),
);

/** The line below an entry's name: how much it changes and what keeps texts out. */
function notesOf(entry: ImportedTranslationResult): string[] {
  return [
    ...(entry.changed > 0 ? [t("import-export.translations.texts", entry.changed)] : []),
    ...(entry.reason ? [t(`import-export.translations.reasons.${entry.reason}`)] : entry.status === "UNMATCHED" ? [t("import-export.translations.notFound")] : []),
    ...ISSUES.flatMap((code) => {
      const count = entry.issues.filter((issue) => issue.code === code).length;
      return count > 0 ? [t(`import-export.translations.issues.${code}`, count)] : [];
    }),
  ];
}

const progressText = computed(() => {
  const now = running.value;
  if (!now) return "";
  if (now.step === "export") return t("import-export.translations.reading", now.done);
  return t(now.step === "check" ? "import-export.translations.checking" : "import-export.translations.writing", { done: now.done, total: now.total });
});
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="title"
    width="720px"
    full-on-mobile
    :busy="running?.step === 'apply'"
    @update:model-value="emit('close')"
  >
    <div class="flex flex-col gap-4">
      <SegmentedControl
        v-model="mode"
        :label="t('import-export.translations.mode')"
        :options="[
          { value: 'export', label: t('import-export.translations.export'), icon: 'aktion-export' },
          { value: 'import', label: t('import-export.translations.import'), icon: 'aktion-import' },
        ]"
        :disabled="!!running"
        @update:model-value="failure = ''"
      />

      <template v-if="mode === 'export'">
        <p class="text-ink-2">
          {{ t("import-export.translations.exportIntro") }}
        </p>
        <FormField
          v-if="!request.asset"
          :label="t('import-export.translations.language')"
        >
          <SegmentedControl
            v-model="language"
            :label="t('import-export.translations.language')"
            :options="CONTENT_LANGUAGES.map((value) => ({ value, label: nameOf(value) }))"
            :disabled="!!running"
          />
        </FormField>
        <CheckBox
          v-model="onlyMissing"
          :label="t('import-export.translations.onlyMissing')"
          :description="t('import-export.translations.onlyMissingHint')"
          :disabled="!!running"
        />
      </template>

      <template v-else>
        <p class="text-ink-2">
          {{ t("import-export.translations.importIntro") }}
        </p>
        <button
          v-if="!file"
          type="button"
          class="flex w-full flex-col items-center gap-1 rounded-card border border-dashed border-gold p-5 text-center transition-colors"
          :class="dragging ? 'bg-parchment-sunk' : 'bg-parchment-card/60 hover:bg-parchment-sunk'"
          data-track="content.translation.file.choose"
          @click="input?.click()"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="dragging = false; take($event.dataTransfer?.files[0])"
        >
          <Icon
            name="ui-upload"
            :size="32"
            class="text-brand"
          />
          <span class="font-semibold">{{ t("import-export.translations.drop") }}</span>
          <span class="text-brand underline">{{ t("import-export.translations.choose") }}</span>
          <span class="meta">{{ t("import-export.translations.formats") }}</span>
        </button>
        <input
          ref="input"
          type="file"
          accept=".json,application/json"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          @change="take(($event.target as HTMLInputElement).files?.[0]); ($event.target as HTMLInputElement).value = ''"
        >
        <div
          v-if="file"
          class="flex flex-wrap items-center gap-3 rounded-card border border-line bg-parchment-card p-3"
        >
          <Icon
            name="ui-file"
            :size="28"
            class="shrink-0"
          />
          <div class="min-w-0 flex-1 basis-48">
            <p class="truncate font-semibold">
              {{ file.name }}
            </p>
            <p class="meta">
              {{ t("import-export.translations.importFor", { language: nameOf(file.language) }) }}
            </p>
          </div>
          <BaseButton
            size="sm"
            :disabled="!!running"
            @click="reset"
          >
            {{ t("import-export.translations.otherFile") }}
          </BaseButton>
        </div>
        <InfoNote
          v-if="file?.unreadable"
          tone="warn"
        >
          {{ t("import-export.translations.unreadable", file.unreadable) }}
        </InfoNote>
      </template>

      <div
        v-if="running"
        role="status"
      >
        <p class="meta mb-1">
          {{ progressText }}
        </p>
        <div
          v-if="running.total > 0"
          class="h-2 w-full overflow-hidden rounded-full bg-parchment-sunk"
        >
          <div
            class="h-full rounded-full bg-gold transition-[width]"
            :style="{ width: `${(running.done / running.total) * 100}%` }"
          />
        </div>
      </div>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>

      <template v-if="mode === 'import' && results">
        <ul class="flex flex-wrap gap-2">
          <li
            v-for="(count, status) in counts"
            v-show="count > 0"
            :key="status"
          >
            <Badge :tone="STATUS_TONES[status]">
              {{ t(`import-export.translations.status.${status}`) }}: {{ count }}
            </Badge>
          </li>
        </ul>
        <CheckBox
          v-if="anyOutdated"
          v-model="outdated"
          :label="t('import-export.translations.outdated')"
          :description="t('import-export.translations.outdatedHint')"
          :disabled="!!running"
          @update:model-value="check"
        />
        <SegmentedControl
          v-if="results.length > 1"
          v-model="filter"
          :label="t('import-export.translations.filter')"
          :options="[
            { value: 'all', label: t('import-export.translations.filters.all') },
            { value: 'changes', label: t('import-export.translations.filters.changes') },
            { value: 'notes', label: t('import-export.translations.filters.notes') },
          ]"
        />
        <p
          v-if="filtered.length === 0"
          class="meta"
        >
          {{ t("import-export.translations.noneShown") }}
        </p>
        <ul
          v-else
          class="flex flex-col divide-y divide-line"
        >
          <li
            v-for="(entry, index) in filtered.slice(0, SHOWN_ENTRIES)"
            :key="index"
            class="flex items-start justify-between gap-3 py-2.5"
          >
            <div class="min-w-0">
              <p class="font-semibold wrap-break-word">
                {{ entry.title }}
              </p>
              <p
                v-for="note in notesOf(entry)"
                :key="note"
                class="meta"
              >
                {{ note }}
              </p>
            </div>
            <Badge
              :tone="STATUS_TONES[entry.status]"
              class="shrink-0"
            >
              {{ t(`import-export.translations.status.${entry.status}`) }}
            </Badge>
          </li>
        </ul>
        <p
          v-if="filtered.length > SHOWN_ENTRIES"
          class="meta"
        >
          {{ t("import-export.translations.more", filtered.length - SHOWN_ENTRIES) }}
        </p>
        <p
          v-if="changing === 0 && !running"
          class="text-ink-2"
        >
          {{ t("import-export.translations.nothingToApply") }}
        </p>
      </template>
    </div>
    <template #footer>
      <BaseButton
        :disabled="running?.step === 'apply'"
        @click="emit('close')"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
      <BaseButton
        v-if="mode === 'export'"
        variant="primary"
        icon="ui-download"
        :loading="running?.step === 'export'"
        data-track="content.translation.file.save"
        @click="exportFile"
      >
        {{ t("import-export.translations.save") }}
      </BaseButton>
      <BaseButton
        v-else-if="results && changing > 0"
        variant="primary"
        icon="aktion-import"
        :loading="running?.step === 'apply'"
        :disabled="!!running"
        data-track="content.translation.file.apply"
        @click="apply"
      >
        {{ t("import-export.translations.apply", changing) }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
