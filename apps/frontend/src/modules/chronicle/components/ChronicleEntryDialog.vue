<script setup lang="ts">
/**
 * Writing a chronicle entry or changing one (game master and editors). A written entry has its text
 * (Markdown with mentions), kind and what it is about; a recorded one keeps those and changes only
 * its session, who reads it and whether it is a thread. Who reads it: the game master's, all
 * players, or those chosen. Changes go through `useVersionedForm` (412 and concurrent changes).
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useMentionSource } from "@/core/content/mentionSource";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { useVersionedForm } from "@/core/ui/versionedForm";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";
import { useParticipantNames } from "@/modules/sessions/participants";

import { type ChronicleEntry, createChronicleEntry, updateChronicleEntry } from "../api";
import {
  blankEntryForm,
  checkEntry,
  createEntryBodyOf,
  type EntryErrors,
  entryChangesOf,
  entryFormOf,
  type ReadersMode,
  SUBJECT_TYPES,
} from "../entryEditing";
import { useChronicleErrorText } from "../errors";
import { CHRONICLE_KINDS, CHRONICLE_TEXT_MAX } from "../model";
import { useChronicleSentences } from "../sentence";
import { useSessionOptions } from "../sessions";

const props = defineProps<{
  campaignId: string;
  /** The entry to change; null for a new one. */
  entry: ChronicleEntry | null;
  /** The session a new entry starts in (the session dialog's); else by time. */
  sessionId?: string | null;
}>();
const open = defineModel<boolean>({ default: false });

// i18n-dynamic: chronicle.kinds.*
const { t } = useAppI18n();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = useChronicleErrorText();
const reload = () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "chronicle") });

const recorded = computed(() => props.entry?.code != null);
const names = useParticipantNames(() => props.campaignId);
const players = computed(() => names.members.value.filter((member) => member.role === "PLAYER"));
const mentions = useMentionSource({
  campaignId: () => props.campaignId,
  members: () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })),
});
const sessions = useSessionOptions(() => props.campaignId);
const sentences = useChronicleSentences(
  () => props.campaignId,
  () => (props.entry ? [props.entry] : []),
);
const recordedSentence = computed(() => {
  if (!props.entry || !recorded.value) return "";
  const sentence = sentences.sentenceOf(props.entry);
  return `${sentence.before}${sentence.subject?.name ?? ""}${sentence.after}`;
});

const editing = useVersionedForm({
  stored: () => (props.entry ? entryFormOf(props.entry) : null),
  blank: () => blankEntryForm(props.sessionId ?? null),
  key: () => props.entry?.id ?? `new:${props.sessionId ?? ""}`,
});
const form = editing.form;
const errors = ref<EntryErrors>({});
const formElement = ref<HTMLFormElement | null>(null);

watch(open, (now) => {
  if (now) {
    editing.discard();
    errors.value = {};
  }
});

const kindOptions = computed(() => CHRONICLE_KINDS.map(({ kind }) => ({ value: kind, label: t(`chronicle.kinds.${kind}` as never) })));
const sessionOptions = computed(() => [
  ...(props.entry ? [] : [{ value: "", label: t("chronicle.dialog.sessionByTime") }]),
  ...sessions.options.value,
  { value: "none", label: t("chronicle.betweenSessions") },
]);
const readerOptions = computed<{ value: ReadersMode; label: string }[]>(() => [
  { value: "GM_ONLY", label: t("chronicle.dialog.gmOnly") },
  { value: "PLAYERS", label: t("chronicle.dialog.players") },
  { value: "CHOSEN", label: t("chronicle.dialog.chosen") },
]);

function fieldError(key: keyof EntryErrors): string {
  const error = errors.value[key];
  if (key === "visibleTo" && error) return t("chronicle.dialog.readersRequired");
  if (error === "required") return t("chronicle.dialog.textRequired");
  if (error === "tooLong") return t("chronicle.dialog.tooLong", { max: CHRONICLE_TEXT_MAX });
  return "";
}

function toggleReader(userId: string, on: boolean): void {
  form.visibleTo = on ? [...new Set([...form.visibleTo, userId])] : form.visibleTo.filter((id) => id !== userId);
}

async function save(): Promise<void> {
  errors.value = checkEntry(form, recorded.value);
  if (Object.keys(errors.value).length > 0) {
    if (formElement.value) focusFirstInvalid(formElement.value);
    return;
  }
  const entry = props.entry;
  if (entry) {
    const body = entryChangesOf(form, entry);
    if (!body) {
      open.value = false;
      return;
    }
    if (await editing.submit(() => updateChronicleEntry(props.campaignId, entry.id, body), { reload, messageOf: errorText })) {
      await reload();
      toast.show(t("chronicle.toast.saved"));
      open.value = false;
    }
    return;
  }
  if (await editing.submit(() => createChronicleEntry(props.campaignId, createEntryBodyOf(form)), { reload, messageOf: errorText })) {
    await reload();
    toast.show(t("chronicle.toast.created"));
    open.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="!entry ? t('chronicle.dialog.newTitle') : recorded ? t('chronicle.dialog.recordedTitle') : t('chronicle.dialog.editTitle')"
    :busy="editing.busy.value"
  >
    <form
      ref="formElement"
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="save"
    >
      <VersionConflictNote
        v-if="editing.conflict.value"
        :asked="editing.asked.value"
        @discard="editing.discard()"
        @keep="editing.keep(save)"
      />
      <template v-if="recorded">
        <p class="font-heading text-[1.0625rem] text-heading">
          {{ recordedSentence }}
        </p>
        <p class="text-[0.9375rem] text-ink-2">
          {{ t("chronicle.dialog.recordedHint") }}
        </p>
      </template>
      <template v-else>
        <FormField
          v-slot="f"
          name="text"
          :label="t('chronicle.dialog.text')"
          :hint="t('chronicle.dialog.textHint')"
          :error="fieldError('text')"
          required
        >
          <RichTextEditor
            :id="f.id"
            v-model="form.text"
            :mentions="mentions"
            autofocus
            :invalid="!!fieldError('text')"
          />
        </FormField>
        <FormField
          v-slot="f"
          name="kind"
          :label="t('chronicle.dialog.kind')"
        >
          <SelectInput
            :id="f.id"
            v-model="form.kind"
            :options="kindOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          name="subjectAssetId"
          :label="t('chronicle.dialog.subject')"
          :hint="t('chronicle.dialog.subjectHint')"
        >
          <ContentReferenceInput
            :id="f.id"
            v-model="form.subjectAssetId"
            :campaign-id="campaignId"
            :types="SUBJECT_TYPES"
            icon="ui-link"
          />
        </FormField>
      </template>
      <FormField
        v-slot="f"
        name="session"
        :label="t('chronicle.dialog.session')"
        :hint="entry ? undefined : t('chronicle.dialog.sessionHint')"
      >
        <SelectInput
          :id="f.id"
          v-model="form.session"
          :options="sessionOptions"
        />
      </FormField>
      <FormField
        name="readers"
        :label="t('chronicle.dialog.visibility')"
      >
        <SegmentedControl
          v-model="form.readers"
          :options="readerOptions"
          :label="t('chronicle.dialog.visibility')"
        />
      </FormField>
      <FormField
        v-if="form.readers === 'CHOSEN'"
        name="visibleTo"
        :label="t('chronicle.dialog.readers')"
        :error="fieldError('visibleTo')"
      >
        <div class="flex flex-wrap gap-x-4">
          <CheckBox
            v-for="player in players"
            :key="player.userId"
            :model-value="form.visibleTo.includes(player.userId)"
            :label="player.name"
            @update:model-value="toggleReader(player.userId, $event)"
          />
        </div>
      </FormField>
      <ToggleSwitch
        v-model="form.openThread"
        :label="t('chronicle.dialog.thread')"
        :description="t('chronicle.dialog.threadHint')"
      />
      <CheckBox
        v-if="form.openThread && entry"
        v-model="form.resolved"
        :label="t('chronicle.dialog.resolved')"
      />
      <InfoNote
        v-if="editing.failure.value"
        tone="danger"
        announce
      >
        {{ editing.failure.value }}
      </InfoNote>
      <button
        type="submit"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
      />
    </form>
    <template #footer>
      <BaseButton
        :disabled="editing.busy.value"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-speichern"
        :loading="editing.busy.value"
        @click="save"
      >
        {{ entry ? t("common.actions.save") : t("chronicle.create") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
