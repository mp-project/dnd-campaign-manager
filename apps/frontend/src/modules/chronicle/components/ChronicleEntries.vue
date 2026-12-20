<script setup lang="ts">
/**
 * Chronicle entries, newest first, under a heading per session (or "between sessions") when
 * `grouped`: time, the kind's sign, a recorded entry's sentence (its subject opening where the
 * reader may) or a written entry's text with mentions and what it is about, and badges for who reads it and open
 * threads. Game master and editors change an entry in `ChronicleEntryDialog`, resolve or reopen a
 * thread at once and delete one after asking. Shared by the chronicle page and the session dialog.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import Icon from "@/components/base/Icon.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { provideContentMentions } from "@/core/content/contentMentions";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";
import { useParticipantNames } from "@/modules/sessions/participants";

import { type ChronicleEntry, deleteChronicleEntry, updateChronicleEntry } from "../api";
import { useChronicleErrorText } from "../errors";
import { groupBySession, isOpenThread, kindIcon } from "../model";
import { useChronicleSentences } from "../sentence";
import { useSessionOptions } from "../sessions";
import ChronicleEntryDialog from "./ChronicleEntryDialog.vue";

const props = withDefaults(
  defineProps<{
    campaignId: string;
    entries: readonly ChronicleEntry[];
    /** Game master and editors in a writable campaign. */
    writable?: boolean;
    /** Headings per session (the page); the session dialog shows one session's entries without. */
    grouped?: boolean;
    /** The session a new entry starts in. */
    sessionId?: string | null;
  }>(),
  { writable: false, grouped: true, sessionId: null },
);

// i18n-dynamic: chronicle.kinds.*
const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = useChronicleErrorText();
const reload = () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "chronicle") });

const names = useParticipantNames(() => props.campaignId);
// Mentions in written entries show current names and open their content.
provideContentMentions(
  () => props.campaignId,
  () => names.members.value.map((member) => ({ userId: member.userId, displayName: member.name })),
);
const sentences = useChronicleSentences(() => props.campaignId, () => props.entries);
const sessions = useSessionOptions(() => props.campaignId);

const groups = computed(() =>
  props.grouped ? groupBySession(props.entries) : [{ key: "all", sessionId: props.sessionId, entries: [...props.entries] }],
);

function headingOf(sessionId: string | null): { title: string; when: string } {
  if (!sessionId) return { title: t("chronicle.betweenSessions"), when: "" };
  const session = sessions.sessionOf(sessionId);
  return { title: sessions.labelOf(sessionId), when: session ? format.date(session.startsAt, "date") : "" };
}


const dialogOpen = ref(false);
const editing = ref<ChronicleEntry | null>(null);
function openDialog(entry: ChronicleEntry | null): void {
  editing.value = entry;
  dialogOpen.value = true;
}

const busy = ref<string | null>(null);
async function setResolved(entry: ChronicleEntry, resolved: boolean): Promise<void> {
  if (busy.value) return;
  busy.value = entry.id;
  try {
    await updateChronicleEntry(props.campaignId, entry.id, { resolved, expectedVersion: entry.version });
    toast.show(t(resolved ? "chronicle.toast.resolved" : "chronicle.toast.reopened"));
  } catch (error) {
    toast.show(errorText(error), { tone: "danger" });
  } finally {
    busy.value = null;
    await reload();
  }
}

const removing = ref<ChronicleEntry | null>(null);
const deleting = ref(false);
const deleteFailure = ref("");
const deleteOpen = computed({
  get: () => !!removing.value,
  set: (open) => {
    if (!open) removing.value = null;
  },
});
function askDelete(entry: ChronicleEntry): void {
  deleteFailure.value = "";
  removing.value = entry;
}
async function remove(): Promise<void> {
  const entry = removing.value;
  if (!entry) return;
  deleting.value = true;
  try {
    await deleteChronicleEntry(props.campaignId, entry.id, entry.version);
    toast.show(t("chronicle.toast.deleted"));
    removing.value = null;
  } catch (error) {
    deleteFailure.value = errorText(error);
  } finally {
    deleting.value = false;
    await reload();
  }
}

function menu(entry: ChronicleEntry): DropdownItem[] {
  return [
    { label: t("chronicle.actions.edit"), icon: "aktion-bearbeiten", action: () => openDialog(entry) },
    ...(entry.openThread
      ? [
          entry.resolvedAt
            ? { label: t("chronicle.actions.reopen"), icon: "ui-flag" as const, action: () => setResolved(entry, false) }
            : { label: t("chronicle.actions.resolve"), icon: "ui-check-circle" as const, action: () => setResolved(entry, true) },
        ]
      : []),
    { label: t("chronicle.actions.delete"), icon: "aktion-loeschen", danger: true, action: () => askDelete(entry) },
  ];
}

defineExpose({ openNew: () => openDialog(null) });
</script>

<template>
  <div class="flex flex-col">
    <section
      v-for="group in groups"
      :key="group.key"
    >
      <header
        v-if="grouped"
        class="sticky top-0 z-[1] flex flex-wrap items-baseline gap-x-3 border-b border-line bg-parchment pt-4 pb-1.5"
      >
        <h3 class="font-heading text-[1.0625rem] font-bold text-heading">
          {{ headingOf(group.sessionId).title }}
        </h3>
        <span class="text-[0.875rem] text-ink-2">
          <template v-if="headingOf(group.sessionId).when">{{ headingOf(group.sessionId).when }} · </template>{{ t("chronicle.entries", group.entries.length, { count: group.entries.length }) }}
        </span>
      </header>
      <ol>
        <li
          v-for="entry in group.entries"
          :key="entry.id"
          class="grid items-start gap-2.5 rounded px-1 py-1.5 hover:bg-parchment-card"
          :class="entry.sessionId ? 'grid-cols-[3.25rem_2rem_minmax(0,1fr)_auto]' : 'grid-cols-[5.5rem_2rem_minmax(0,1fr)_auto]'"
        >
          <time
            class="flex flex-col pt-1 text-[0.8125rem] leading-tight text-ink-3 tabular-nums"
            :datetime="entry.occurredAt"
            :title="format.date(entry.occurredAt, 'dateTime')"
          >
            <span v-if="!entry.sessionId">{{ format.date(entry.occurredAt, "date") }}</span>
            <span>{{ format.date(entry.occurredAt, "time") }}</span>
          </time>
          <span
            class="flex size-7 items-center justify-center rounded-full border border-gold-soft bg-parchment-card text-earth"
            :title="t(`chronicle.kinds.${entry.kind}` as never)"
          >
            <Icon
              :name="kindIcon(entry.kind)"
              :size="16"
            />
            <span class="sr-only">{{ t(`chronicle.kinds.${entry.kind}` as never) }}</span>
          </span>
          <div class="min-w-0 pt-0.5 text-[0.9375rem]">
            <p
              v-if="entry.code"
              :class="entry.resolvedAt && 'text-ink-2 line-through'"
            >
              {{ sentences.sentenceOf(entry).before }}<ReferenceName
                v-if="sentences.sentenceOf(entry).subject"
                class="font-semibold"
                :name="sentences.sentenceOf(entry).subject?.name ?? ''"
                :open="sentences.sentenceOf(entry).subject?.open"
              />{{ sentences.sentenceOf(entry).after }}
            </p>
            <SafeHtml
              v-else-if="entry.textHtml"
              class="rich-text"
              :class="entry.resolvedAt && 'text-ink-2'"
              :html="entry.textHtml"
            />
            <p
              v-if="!entry.code && sentences.subjectOf(entry)"
              class="mt-0.5 flex items-center gap-1.5 text-[0.875rem] text-ink-2"
              :title="t('chronicle.dialog.subject')"
            >
              <Icon
                name="ui-link"
                :size="16"
                class="shrink-0"
              />
              <span class="sr-only">{{ t("chronicle.dialog.subject") }}:</span>
              <ReferenceName
                :name="sentences.subjectOf(entry)?.name ?? ''"
                :open="sentences.subjectOf(entry)?.open"
              />
            </p>
            <span
              v-if="entry.visibility === 'GM_ONLY' || entry.visibleTo?.length || entry.openThread"
              class="mt-1 flex flex-wrap gap-1"
            >
              <Badge
                v-if="entry.openThread"
                :tone="isOpenThread(entry) ? 'warn' : 'ok'"
                icon="ui-flag"
              >
                {{ isOpenThread(entry) ? t("chronicle.badges.openThread") : t("chronicle.badges.resolved") }}
              </Badge>
              <Badge
                v-if="entry.visibility === 'GM_ONLY'"
                tone="neutral"
                icon="ui-lock"
              >
                {{ t("chronicle.badges.gmOnly") }}
              </Badge>
              <Badge
                v-else-if="entry.visibleTo?.length"
                tone="neutral"
                icon="ui-users"
                :title="entry.visibleTo.map(names.nameOf).join(', ')"
              >
                {{ t("chronicle.badges.chosen") }}
              </Badge>
            </span>
          </div>
          <DropdownMenu
            v-if="writable"
            :items="menu(entry)"
            :label="t('chronicle.actions.menu')"
            :disabled="busy === entry.id"
          />
          <span v-else />
        </li>
      </ol>
    </section>

    <ChronicleEntryDialog
      v-if="writable"
      v-model="dialogOpen"
      :campaign-id="campaignId"
      :entry="editing"
      :session-id="sessionId"
    />
    <ModalDialog
      v-model="deleteOpen"
      :title="t('chronicle.deleteTitle')"
      :busy="deleting"
    >
      <div class="flex flex-col gap-3">
        <p>{{ t("chronicle.deleteText") }}</p>
        <InfoNote
          v-if="deleteFailure"
          tone="danger"
          announce
        >
          {{ deleteFailure }}
        </InfoNote>
      </div>
      <template #footer>
        <BaseButton
          :disabled="deleting"
          @click="removing = null"
        >
          {{ t("common.actions.cancel") }}
        </BaseButton>
        <BaseButton
          variant="danger"
          icon="aktion-loeschen"
          :loading="deleting"
          @click="remove"
        >
          {{ t("chronicle.deleteConfirm") }}
        </BaseButton>
      </template>
    </ModalDialog>
  </div>
</template>
