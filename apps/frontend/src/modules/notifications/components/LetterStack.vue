<script setup lang="ts">
/**
 * The current letters at the top right of the work surface, a layer of their own above it (placed
 * absolutely, they move no content). They stay until a letter is archived or deleted; unread ones
 * come first with their seal. Desktop: up to five side by side, the rest behind "+N" in the inbox;
 * mobile: the newest one with the number of letters. Also holds the letter dialog.
 *
 * Desktop: a note beside the letters points out what arrived (once per letter and sign-in, also
 * for the letters waiting after signing in) and goes after a few seconds or on a click.
 */
import { useInfiniteQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, ref, watch } from "vue";

import { useAppI18n } from "@/core/i18n";

import type { Letter } from "../api";
import { takeUnannounced } from "../announced";
import { useLetterText } from "../letters";
import { lettersQuery } from "../queries";
import { useReadyLetters } from "../ready";
import { useLetterStore } from "../store";
import LetterDialog from "./LetterDialog.vue";
import LetterIcon from "./LetterIcon.vue";

const MAX = 5;

const { t } = useAppI18n();
const store = useLetterStore();
const textOf = useLetterText();
const letters = useInfiniteQuery(lettersQuery("current"));

// Only letters whose subject is loaded show, so none shows a state older than itself.
const loaded = useReadyLetters(
  computed<Letter[]>(() => letters.data.value?.pages.flatMap((page) => page.data) ?? []),
  useQueryClient(),
);
const sorted = computed(() => [...loaded.value].sort((a, b) => Number(a.readAt !== null) - Number(b.readAt !== null)));
const shown = computed(() => sorted.value.slice(0, MAX));
const more = computed(() => {
  const rest = loaded.value.length - MAX;
  if (letters.hasNextPage.value) return `+${Math.max(rest, 0)}+`;
  return rest > 0 ? `+${rest}` : "";
});
const newest = computed(() => sorted.value[0] ?? null);

const NOTE_MS = 3000;
const note = ref<string | null>(null);
let noteTimer = 0;

function hideNote(): void {
  window.clearTimeout(noteTimer);
  note.value = null;
}

// What arrived since the last look: one letter by its sender, several by their number.
watch(
  loaded,
  (list) => {
    const fresh = takeUnannounced(list);
    if (!fresh.length) return;
    note.value =
      fresh.length === 1
        ? t("notifications.stack.noteOne", { from: textOf(fresh[0]!).from })
        : t("notifications.stack.noteMany", fresh.length, { count: fresh.length });
    // A plain timer: the note is state that ends, not an animation (its fade is CSS).
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(hideNote, NOTE_MS);
  },
  { immediate: true },
);
onBeforeUnmount(() => window.clearTimeout(noteTimer));

function open(letter: Letter): void {
  hideNote();
  store.show(letter);
}

function label(letter: Letter): string {
  const title = textOf(letter).title;
  return letter.readAt ? t("notifications.stack.read", { title }) : t("notifications.stack.unread", { title });
}
</script>

<template>
  <div
    v-if="shown.length"
    class="pointer-events-none absolute top-0.5 right-6 z-25 hidden flex-row-reverse items-center gap-1.5 md:flex"
    :aria-label="t('notifications.stack.label')"
    role="group"
  >
    <button
      v-for="letter in shown"
      :key="letter.id"
      type="button"
      class="letter-in group pointer-events-auto relative rounded-control px-0.5 transition-transform hover:translate-y-0.5 hover:scale-110 focus-visible:outline-2 focus-visible:outline-primary"
      :aria-label="label(letter)"
      @click="open(letter)"
    >
      <LetterIcon
        :sealed="!letter.readAt"
        :size="46"
      />
      <span class="pointer-events-none absolute top-full right-0 z-10 mt-1 w-max max-w-64 truncate rounded-control border border-gold/60 bg-parchment-card px-2.5 py-1 text-[0.84375rem] text-heading opacity-0 shadow-soft transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {{ textOf(letter).title }}
      </span>
    </button>
    <RouterLink
      v-if="more"
      :to="{ name: 'inbox' }"
      class="num pointer-events-auto rounded-full border border-gold bg-parchment-card px-2 py-0.5 text-[0.8125rem] font-semibold text-brand"
      :aria-label="t('notifications.stack.more')"
    >
      {{ more }}
    </RouterLink>
    <Transition name="fade">
      <button
        v-if="note"
        type="button"
        class="pointer-events-auto mr-1 rounded-control border border-gold bg-parchment-card px-3 py-1.5 text-sm whitespace-nowrap text-heading shadow-soft"
        role="status"
        @click="hideNote"
      >
        {{ note }}
      </button>
    </Transition>
  </div>

  <RouterLink
    v-if="newest && loaded.length > 1"
    :to="{ name: 'inbox' }"
    class="letter-in pointer-events-auto absolute top-0.5 right-4 z-25 md:hidden"
    :aria-label="t('notifications.stack.mobile', loaded.length, { count: loaded.length })"
  >
    <LetterIcon
      :sealed="!newest.readAt"
      :size="38"
    />
    <span class="num absolute -top-1 -left-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.75rem] font-bold text-parchment-card">{{ loaded.length }}</span>
  </RouterLink>
  <button
    v-else-if="newest"
    type="button"
    class="letter-in pointer-events-auto absolute top-0.5 right-4 z-25 md:hidden"
    :aria-label="label(newest)"
    @click="store.show(newest)"
  >
    <LetterIcon
      :sealed="!newest.readAt"
      :size="38"
    />
  </button>

  <LetterDialog />
</template>

<style scoped>
/* A letter arriving drops in once; a state change of one element, so plain CSS. */
.letter-in {
  animation: letter-in var(--motion-duration-base) var(--motion-ease-out);
}

@keyframes letter-in {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.9);
  }
}

:root[data-reduced-motion] .letter-in {
  animation: none;
}
</style>
