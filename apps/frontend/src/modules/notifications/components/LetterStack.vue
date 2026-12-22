<script setup lang="ts">
/**
 * The current letters at the top right of the work surface, a layer of their own above it (placed
 * absolutely, they move no content), in front of the seasonal garland below the top bar. They stay until a letter is archived or deleted; unread ones
 * come first with their seal. Desktop: up to five side by side, the rest behind "+N" in the inbox;
 * mobile: the newest one with the number of letters. Also holds the letter dialog; on the inbox
 * page a letter opens there instead.
 *
 * Desktop: a note beside the letters points out what arrived (once per letter and sign-in, also
 * for the letters waiting after signing in) and goes after a few seconds or on a click.
 */
import { useInfiniteQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import MotionPresence from "@/core/motion/MotionPresence.vue";
import { useFlow } from "@/core/motion/effects";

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
const { relative } = useFormat();
const route = useRoute();
const router = useRouter();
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

const flow = useFlow(() => "letter");
const stack = ref<HTMLElement>();
const single = ref<HTMLElement | { $el: HTMLElement }>();
const lettersIn = () => [...(stack.value?.querySelectorAll<HTMLElement>("[data-letter]") ?? [])];

watch(
  () => shown.value.map((letter) => letter.id),
  (ids, before = []) => {
    const engine = flow.value;
    if (!engine) return;
    const old = lettersIn();
    const glide = stack.value ? engine.captureList(stack.value, old) : undefined;
    void nextTick(() => {
      const now = lettersIn();
      const fresh = new Set(ids.filter((id) => !before.includes(id)));
      glide?.(now.filter((element) => !fresh.has(element.dataset.letter!)));
      engine.dropLetters(now.filter((element) => fresh.has(element.dataset.letter!)));
      const newestLetter = single.value && "$el" in single.value ? single.value.$el : single.value;
      if (newestLetter && ids[0] !== before[0]) engine.dropLetters([newestLetter]);
    });
  },
  { immediate: true },
);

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
  if (route.name === "inbox" || route.name === "inbox-archive") void router.push({ name: "inbox", query: { brief: letter.id } });
  else store.show(letter, sorted.value.filter((other) => !other.readAt));
}

function label(letter: Letter): string {
  const title = textOf(letter).title;
  return letter.readAt ? t("notifications.stack.read", { title }) : t("notifications.stack.unread", { title });
}
</script>

<template>
  <div
    v-if="shown.length"
    ref="stack"
    class="pointer-events-none absolute top-0.5 right-6 z-27 hidden flex-row-reverse items-center gap-1.5 md:flex"
    :aria-label="t('notifications.stack.label')"
    role="group"
  >
    <button
      v-for="letter in shown"
      :key="letter.id"
      type="button"
      :data-letter="letter.id"
      :class="!flow && 'letter-in'"
      class="group pointer-events-auto relative rounded-control px-0.5 transition-transform hover:translate-y-0.5 hover:scale-110 focus-visible:outline-2 focus-visible:outline-primary"
      :aria-label="label(letter)"
      @click="open(letter)"
    >
      <LetterIcon
        :sealed="!letter.readAt"
        :size="46"
      />
      <span class="pointer-events-none absolute top-full right-0 z-10 mt-1 grid w-80 gap-0.5 rounded-control border border-gold/60 bg-parchment-card px-3.5 py-2.5 text-left opacity-0 shadow-soft transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <span class="meta truncate">{{ t("notifications.letter.fromWhen", { from: textOf(letter).from, when: relative(letter.createdAt) }) }}</span>
        <span class="font-heading leading-snug font-bold text-heading">{{ textOf(letter).title }}</span>
        <span class="line-clamp-2 text-[0.875rem] text-ink-2">{{ textOf(letter).body }}</span>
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
    <MotionPresence effect="note">
      <button
        v-if="note"
        type="button"
        class="pointer-events-auto mr-1 rounded-control border border-gold bg-parchment-card px-3 py-1.5 text-sm whitespace-nowrap text-heading shadow-soft"
        role="status"
        @click="hideNote"
      >
        {{ note }}
      </button>
    </MotionPresence>
  </div>

  <RouterLink
    v-if="newest && loaded.length > 1"
    ref="single"
    :class="!flow && 'letter-in'"
    :to="{ name: 'inbox' }"
    class="pointer-events-auto absolute top-0.5 right-4 z-27 md:hidden"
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
    ref="single"
    :class="!flow && 'letter-in'"
    type="button"
    class="pointer-events-auto absolute top-0.5 right-4 z-27 md:hidden"
    :aria-label="label(newest)"
    @click="open(newest)"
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
