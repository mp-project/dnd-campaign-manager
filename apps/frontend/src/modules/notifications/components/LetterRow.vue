<script setup lang="ts">
/**
 * A letter in the inbox's list: picture, sender and time, title and the beginning of its text;
 * unread ones with a seal. What can be answered is answered right here (`LetterKind.answer`), and
 * the letter archived or brought back without opening it.
 */
import { computed } from "vue";

import IconButton from "@/components/base/IconButton.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { letterKind } from "@/core/letters";

import type { Letter } from "../api";
import { useLetterText } from "../letters";
import LetterPicture from "./LetterPicture.vue";

const props = defineProps<{ letter: Letter; active: boolean; busy: boolean }>();
const emit = defineEmits<{ open: []; archive: []; restore: []; answered: [] }>();

const { t } = useAppI18n();
const { date, relative } = useFormat();
const textOf = useLetterText();

const content = computed(() => textOf(props.letter));
const answer = computed(() => letterKind(props.letter.kind)?.answer);
</script>

<template>
  <li
    class="relative rounded-control border-l-4 px-3 py-3 transition-colors hover:bg-parchment-sunk"
    :class="active ? 'border-primary bg-primary-soft' : letter.readAt ? 'border-transparent' : 'border-gold bg-parchment-sunk/60'"
  >
    <button
      type="button"
      class="flex w-full items-start gap-3 rounded-control pr-10 text-left focus-visible:outline-2 focus-visible:outline-primary"
      :aria-current="active || undefined"
      @click="emit('open')"
    >
      <LetterPicture :letter="letter" />
      <span class="min-w-0 flex-1">
        <span class="meta flex items-center gap-1.5">
          <span
            v-if="!letter.readAt"
            class="size-2.5 shrink-0 rounded-full bg-primary"
            aria-hidden="true"
          />
          <span class="truncate">{{ content.from }}</span>
          <time
            class="shrink-0"
            :datetime="letter.createdAt"
            :title="date(letter.createdAt, 'dateTime')"
          >· {{ relative(letter.createdAt) }}</time>
        </span>
        <span
          class="line-clamp-2 font-heading text-[1.0625rem] leading-snug text-heading"
          :class="!letter.readAt && 'font-bold'"
        >
          <span
            v-if="!letter.readAt"
            class="sr-only"
          >{{ t("notifications.inbox.unread") }}</span>
          {{ content.title }}
        </span>
        <span class="mt-0.5 line-clamp-2 text-[0.9375rem] text-ink-2">{{ content.body }}</span>
      </span>
    </button>
    <IconButton
      v-if="letter.archivedAt"
      class="absolute! top-2 right-1"
      size="sm"
      icon="ui-refresh"
      :label="t('notifications.inbox.restoreLetter', { title: content.title })"
      :disabled="busy"
      @click="emit('restore')"
    />
    <IconButton
      v-else
      class="absolute! top-2 right-1"
      size="sm"
      icon="orig-truhe"
      :label="t('notifications.inbox.archiveLetter', { title: content.title })"
      :disabled="busy"
      @click="emit('archive')"
    />
    <component
      :is="answer"
      v-if="answer && !letter.archivedAt"
      :letter="letter"
      class="mt-2.5"
      @done="emit('answered')"
    />
  </li>
</template>
