<script setup lang="ts">
/**
 * The translations of a piece of content, for whoever may edit it: every text with the original
 * beside it, and the pictures. What stays empty shows the original; values, links and release are the
 * content's and the same in every language. The original's language has to be stated first.
 * The texts are saved together, the pictures at once (`CoverPicker`).
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";
import { useAppI18n } from "@/core/i18n";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { useToast } from "@/core/ui/toast";
import { useVersionedForm } from "@/core/ui/versionedForm";
import TranslatedPictures from "@/modules/media/components/TranslatedPictures.vue";
import { useContentFrame } from "@/modules/content-frame/frame";

import { updateContentTranslation } from "../api";
import { openTranslationFile } from "../translationFileRequest";
import { contentTranslationQuery } from "../queries";
import { textGroupsOf, textNameOf, textsToStore, type TranslatableText } from "../translationTexts";
import ContentLanguageField from "./ContentLanguageField.vue";

const props = defineProps<{ campaignId: string; assetId: string }>();
const open = defineModel<boolean>({ required: true });

/** Longer single-line texts get more than one line to write in. */
const LONG_LINE = 200;

// i18n-dynamic: common.contentLanguage.names.*, common.contentLanguage.fields.*
const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const nameOf = (language: ContentLanguage) => t(`common.contentLanguage.names.${language}`);

const frame = useContentFrame(() => props.campaignId, () => props.assetId);
const stated = computed(() => frame.data.value?.license);
const targets = computed(() => CONTENT_LANGUAGES.filter((language) => language !== stated.value?.language));
const chosen = ref<ContentLanguage | null>(null);
const language = computed<ContentLanguage | null>(() => {
  if (!stated.value?.language) return null;
  return chosen.value && targets.value.includes(chosen.value) ? chosen.value : (targets.value[0] ?? null);
});
const loaded = useQuery(
  computed(() => ({ ...contentTranslationQuery(props.campaignId, props.assetId, language.value ?? "en"), enabled: !!language.value })),
);
const translation = computed(() => (loaded.data.value?.language === language.value ? loaded.data.value : undefined));
const groups = computed(() => textGroupsOf(translation.value?.texts ?? []));

const editing = useVersionedForm<Record<string, string>>({
  stored: () => (translation.value ? Object.fromEntries(translation.value.texts.map((text) => [text.path, text.translation ?? ""])) : null),
  blank: () => ({}),
  key: () => language.value,
});
const { form } = editing;
const filled = computed(() => translation.value?.texts.filter((text) => form[text.path]?.trim()).length ?? 0);
const tooLong = (text: TranslatableText) => (form[text.path] ?? "").trim().length > text.maxLength;
const anyTooLong = computed(() => (translation.value?.texts ?? []).some(tooLong));

const leaveGuard = useLeaveGuard(() => editing.unsaved.value);
const close = () => leaveGuard.confirm(() => (open.value = false));
const switchTo = (next: ContentLanguage) => leaveGuard.confirm(() => (chosen.value = next));

const reload = () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "imports", "translation", props.assetId) });

async function save(): Promise<void> {
  const current = translation.value;
  const target = language.value;
  if (!current || !target || anyTooLong.value) return;
  const stored = await editing.submit(
    () =>
      updateContentTranslation(props.campaignId, props.assetId, target, { texts: textsToStore(form), expectedVersion: translation.value?.version ?? null }),
    { reload },
  );
  if (!stored) return;
  queryClient.setQueryData(contentTranslationQuery(props.campaignId, props.assetId, target).queryKey, stored);
  toast.show(t(stored.version ? "common.contentLanguage.translationSaved" : "common.contentLanguage.translationRemoved"));
  await queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId) });
}

/** The same translation as a file, for another program or an AI; a file brought back shows here. */
function openFile(): void {
  const current = translation.value;
  if (!current || !language.value) return;
  const title = current.texts.find((text) => text.path === "title")?.original ?? "";
  const asset = { id: props.assetId, assetType: current.assetType, title };
  leaveGuard.confirm(() => {
    editing.discard();
    openTranslationFile({ campaignId: props.campaignId, mode: "export", language: language.value ?? "en", asset });
  });
}

/** The emptied texts still have to be saved, like any other change. */
function clear(): void {
  for (const text of translation.value?.texts ?? []) form[text.path] = "";
}

watch(
  () => frame.isError.value,
  (failed) => {
    if (failed) toast.show(t(errorMessageKey(frame.error.value)), { tone: "danger" });
  },
);
</script>

<template>
  <ModalDialog
    :model-value="open"
    :title="t('common.contentLanguage.translate')"
    width="1040px"
    full-on-mobile
    :busy="editing.busy.value"
    @update:model-value="close"
  >
    <FormSkeleton
      v-if="frame.isPending.value || (language && loaded.isPending.value)"
      bare
      no-footer
      :fields="4"
    />
    <div
      v-else-if="stated && !language"
      class="flex flex-col gap-4"
    >
      <InfoNote>{{ t("common.contentLanguage.originalFirst") }}</InfoNote>
      <ContentLanguageField
        :campaign-id="campaignId"
        :stated="stated"
      />
    </div>
    <InfoNote
      v-else-if="loaded.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(loaded.error.value)) }}
    </InfoNote>
    <form
      v-else-if="translation && language && stated?.language"
      class="flex flex-col gap-6"
      novalidate
      @submit.prevent="save"
    >
      <div class="flex flex-col gap-3">
        <SegmentedControl
          v-if="targets.length > 1"
          :model-value="language"
          :options="targets.map((value) => ({ value, label: nameOf(value) }))"
          :label="t('common.contentLanguage.translateInto')"
          class="max-w-md"
          @update:model-value="switchTo($event as ContentLanguage)"
        />
        <p class="text-ink-2">
          {{ t("common.contentLanguage.translateIntro", { original: nameOf(stated.language), language: nameOf(language) }) }}
        </p>
        <p
          class="text-[0.8125rem] text-ink-3"
          aria-live="polite"
        >
          {{ t("common.contentLanguage.filled", { filled, total: translation.texts.length }) }}
        </p>
      </div>
      <VersionConflictNote
        v-if="editing.conflict.value"
        :busy="editing.busy.value"
        :asked="editing.asked.value"
        @reload="editing.discard()"
        @keep="editing.keep(save)"
      />
      <InfoNote
        v-else-if="editing.failure.value"
        tone="danger"
        announce
      >
        {{ editing.failure.value }}
      </InfoNote>
      <section
        v-for="group in groups"
        :key="group.title"
        class="flex flex-col gap-4"
      >
        <h3
          v-if="group.title"
          class="border-b border-line pb-1 font-semibold text-ink"
        >
          {{ group.title }}
        </h3>
        <FormField
          v-for="text in group.texts"
          v-slot="f"
          :key="text.path"
          :name="text.path"
          :label="t(`common.contentLanguage.fields.${textNameOf(text)}` as 'common.contentLanguage.fields.text')"
          :error="tooLong(text) ? t('common.richText.tooLong', { max: text.maxLength }) : undefined"
        >
          <div class="grid items-start gap-3 md:grid-cols-2">
            <div
              class="card-sunk max-h-80 overflow-y-auto px-3 py-2.5 text-[0.9375rem] wrap-break-word whitespace-pre-wrap text-ink-2"
              :lang="stated.language"
              tabindex="0"
              role="group"
              :aria-label="t('common.contentLanguage.original')"
            >
              {{ text.original }}
            </div>
            <RichTextEditor
              v-if="text.kind === 'markdown'"
              :id="f.id"
              v-model="form[text.path]"
              :invalid="f.invalid"
              :lang="language"
            />
            <TextArea
              v-else-if="text.maxLength > LONG_LINE"
              :id="f.id"
              v-model="form[text.path]"
              :rows="3"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :lang="language"
            />
            <TextInput
              v-else
              :id="f.id"
              v-model="form[text.path]"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
              :lang="language"
            />
          </div>
        </FormField>
      </section>
      <TranslatedPictures
        :campaign-id="campaignId"
        :asset-id="assetId"
        :language="language"
        :default-alt="form.title?.trim() || (translation.texts[0]?.original ?? '')"
      />
      <button
        type="submit"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
      />
    </form>
    <template #footer>
      <BaseButton
        v-if="filled > 0"
        variant="ghost"
        icon="aktion-loeschen"
        :disabled="editing.busy.value"
        @click="clear"
      >
        {{ t("common.contentLanguage.clear") }}
      </BaseButton>
      <BaseButton
        v-if="translation"
        variant="ghost"
        icon="ui-file"
        :disabled="editing.busy.value"
        data-track="content.translation.file.open"
        @click="openFile"
      >
        {{ t("import-export.translations.asFile") }}
      </BaseButton>
      <BaseButton
        :disabled="editing.busy.value"
        @click="close"
      >
        {{ t("common.actions.close") }}
      </BaseButton>
      <BaseButton
        v-if="translation"
        variant="primary"
        icon="aktion-speichern"
        :loading="editing.busy.value"
        :disabled="!editing.dirty.value || anyTooLong"
        @click="save"
      >
        {{ t("common.actions.save") }}
      </BaseButton>
    </template>
  </ModalDialog>
  <UnsavedChangesDialog :guard="leaveGuard" />
</template>
