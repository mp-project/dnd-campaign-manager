<script setup lang="ts">
/**
 * One letter, opened from the stack or the inbox: sender, time, title and text, and below them what
 * the letter's kind shows about its subject (`LetterKind.component`: an invitation to answer …),
 * loaded before the letter showed. Opening marks it read; archive or restore and delete in the footer.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { logger } from "@/core/log/logger";
import { letterKind } from "@/core/letters";

import { archiveLetter, deleteLetter, readLetter, restoreLetter } from "../api";
import { useLetterText } from "../letters";
import { reloadLetters } from "../queries";
import { useLetterStore } from "../store";
import LetterIcon from "./LetterIcon.vue";

const { t } = useAppI18n();
const { date, relative } = useFormat();
const queryClient = useQueryClient();
const store = useLetterStore();
const textOf = useLetterText();

const letter = computed(() => store.open);
const content = computed(() => (letter.value ? textOf(letter.value) : null));
const visible = computed({
  get: () => letter.value !== null,
  set: (value) => {
    if (!value) store.close();
  },
});
const busy = ref(false);
const failure = ref("");

const reload = () => reloadLetters(queryClient);
/** What the letter's kind shows below the text (an invitation to answer …), if anything. */
const subject = computed(() => (letter.value ? letterKind(letter.value.kind)?.component : undefined));

const readMutation = useMutation({ mutationFn: (id: string) => readLetter(id) });
const archiveMutation = useMutation({ mutationFn: (id: string) => archiveLetter(id) });
const restoreMutation = useMutation({ mutationFn: (id: string) => restoreLetter(id) });
const deleteMutation = useMutation({ mutationFn: (id: string) => deleteLetter(id) });

watch(letter, async (opened) => {
  failure.value = "";
  if (!opened || opened.readAt) return;
  try {
    await readMutation.mutateAsync(opened.id);
    await reload();
  } catch (error) {
    // Reading is only a mark; the letter is open either way, and the next opening tries again.
    logger.warn("Letter could not be marked read", { error });
  }
});

async function run(action: (id: string) => Promise<unknown>): Promise<void> {
  if (!letter.value) return;
  busy.value = true;
  failure.value = "";
  try {
    await action(letter.value.id);
    store.close();
    await reload();
  } catch (error) {
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="visible"
    :title="content?.title ?? ''"
    :busy="busy"
  >
    <article
      v-if="letter && content"
      class="rounded-card border border-gold/60 bg-parchment-card p-4 md:p-5"
    >
      <header class="flex items-start gap-3 border-b border-gold/40 pb-3">
        <LetterIcon :size="40" />
        <div class="min-w-0 flex-1">
          <p
            class="meta"
            :title="date(letter.createdAt, 'dateTime')"
          >
            {{ t("notifications.letter.fromWhen", { from: content.from, when: relative(letter.createdAt) }) }}
          </p>
          <h3 class="font-heading text-[1.1875rem] leading-snug font-bold text-heading">
            {{ content.title }}
          </h3>
        </div>
      </header>
      <p class="mt-3 whitespace-pre-line">
        {{ content.body }}
      </p>
      <component
        :is="subject"
        v-if="subject"
        :letter="letter"
        class="mt-4"
        @done="store.close()"
      />
      <p
        v-if="letter.kind === 'ADMIN_MESSAGE'"
        class="mt-4 border-t border-gold/40 pt-2 text-[0.8125rem] text-ink-3"
      >
        {{ t("notifications.letter.teamSafety") }}
      </p>
    </article>
    <InfoNote
      v-if="failure"
      tone="danger"
      announce
      class="mt-3"
    >
      {{ failure }}
    </InfoNote>
    <template #footer>
      <div class="flex gap-2">
        <BaseButton
          variant="ghost"
          icon="aktion-loeschen"
          class="text-danger"
          :disabled="busy"
          @click="run(deleteMutation.mutateAsync)"
        >
          {{ t("notifications.letter.delete") }}
        </BaseButton>
        <BaseButton
          v-if="letter && !letter.archivedAt"
          icon="orig-truhe"
          :disabled="busy"
          @click="run(archiveMutation.mutateAsync)"
        >
          {{ t("notifications.letter.archive") }}
        </BaseButton>
        <BaseButton
          v-else
          icon="ui-refresh"
          :disabled="busy"
          @click="run(restoreMutation.mutateAsync)"
        >
          {{ t("notifications.letter.restore") }}
        </BaseButton>
      </div>
    </template>
  </ModalDialog>
</template>
