<script setup lang="ts">
/**
 * The standard field for longer text that is changed where it is read (a campaign's description,
 * …): the text as the server rendered it (`html`, through `SafeHtml`), and for those who may change
 * it "Bearbeiten", which turns the same place into the `RichTextEditor` with "Speichern" and
 * "Abbrechen". `save` gets the Markdown and returns the request's promise: the editor stays busy
 * meanwhile and open with the error if it fails, closes when it succeeds. In forms the
 * `RichTextEditor` itself is the field.
 */
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import type { MentionSource } from "@/core/content/mentionSource";
import { useAppI18n } from "@/core/i18n";

import RichTextEditor from "./RichTextEditor.vue";

const props = withDefaults(
  defineProps<{
    /** The stored text (Markdown), what the editor starts with. */
    value: string | null;
    /** The same text rendered by the server; shown while not editing. */
    html: string | null;
    editable?: boolean;
    /** Names the field (button label and screen readers). */
    label: string;
    /** Shown when there is no text yet. */
    empty?: string;
    placeholder?: string;
    /** Longest text the field takes (characters of Markdown); longer is refused before sending. */
    maxLength?: number;
    mentions?: MentionSource | null;
    save: (markdown: string) => Promise<unknown>;
  }>(),
  { editable: false, empty: "", placeholder: "", maxLength: undefined, mentions: null },
);
const { t } = useAppI18n();

const editing = ref(false);
const draft = ref("");
const busy = ref(false);
const failure = ref("");

function start(): void {
  draft.value = props.value ?? "";
  failure.value = "";
  editing.value = true;
}

async function submit(): Promise<void> {
  const markdown = draft.value.trim();
  if (props.maxLength !== undefined && markdown.length > props.maxLength) {
    failure.value = t("common.richText.tooLong", { max: props.maxLength });
    return;
  }
  if (markdown === (props.value ?? "").trim()) {
    editing.value = false;
    return;
  }
  busy.value = true;
  failure.value = "";
  try {
    await props.save(markdown);
    editing.value = false;
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div
    v-if="editing"
    class="flex flex-col gap-3"
  >
    <RichTextEditor
      v-model="draft"
      :aria-label="label"
      :placeholder="placeholder"
      :mentions="mentions"
      :invalid="!!failure"
    />
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
    >
      {{ failure }}
    </InfoNote>
    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <BaseButton
        size="sm"
        :disabled="busy"
        @click="editing = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        size="sm"
        icon="aktion-speichern"
        :disabled="busy"
        @click="submit"
      >
        {{ t("common.actions.save") }}
      </BaseButton>
    </div>
  </div>
  <div
    v-else
    class="flex flex-col gap-2"
  >
    <SafeHtml
      v-if="html"
      :html="html"
    />
    <p
      v-else
      class="meta"
    >
      {{ empty }}
    </p>
    <BaseButton
      v-if="editable"
      size="sm"
      variant="ghost"
      icon="aktion-bearbeiten"
      class="self-start"
      :aria-label="t('common.richText.editLabel', { label })"
      @click="start"
    >
      {{ t("common.actions.edit") }}
    </BaseButton>
  </div>
</template>
