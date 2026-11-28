<script setup lang="ts">
/**
 * The current letters at the top right of the work surface, a layer of their own above it (placed
 * absolutely, they move no content). They stay until a letter is archived or deleted; unread ones
 * come first with their seal. Desktop: up to five side by side, the rest behind "+N" in the inbox;
 * mobile: the newest one with the number of letters. Also holds the letter dialog.
 */
import { useInfiniteQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

import type { Letter } from "../api";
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

function label(letter: Letter): string {
  const title = textOf(letter).title;
  return letter.readAt ? t("notifications.stack.read", { title }) : t("notifications.stack.unread", { title });
}
</script>

<template>
  <div
    v-if="shown.length"
    class="pointer-events-none absolute top-0.5 right-6 z-25 hidden flex-row-reverse items-center gap-1 md:flex"
    :aria-label="t('notifications.stack.label')"
    role="group"
  >
    <button
      v-for="letter in shown"
      :key="letter.id"
      type="button"
      class="letter-in group pointer-events-auto relative rounded-control px-0.5 transition-transform hover:translate-y-0.5 hover:scale-110 focus-visible:outline-2 focus-visible:outline-primary"
      :aria-label="label(letter)"
      @click="store.show(letter)"
    >
      <LetterIcon
        :sealed="!letter.readAt"
        :size="28"
      />
      <span class="pointer-events-none absolute top-full right-0 z-10 mt-1 w-max max-w-64 truncate rounded-control border border-gold/60 bg-parchment-card px-2.5 py-1 text-[0.84375rem] text-heading opacity-0 shadow-soft transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {{ textOf(letter).title }}
      </span>
    </button>
    <RouterLink
      v-if="more"
      :to="{ name: 'inbox' }"
      class="num pointer-events-auto rounded-full border border-gold bg-parchment-card px-1.5 text-[0.71875rem] font-semibold text-brand"
      :aria-label="t('notifications.stack.more')"
    >
      {{ more }}
    </RouterLink>
  </div>

  <RouterLink
    v-if="newest && loaded.length > 1"
    :to="{ name: 'inbox' }"
    class="letter-in pointer-events-auto absolute top-0.5 right-4 z-25 md:hidden"
    :aria-label="t('notifications.stack.mobile', loaded.length, { count: loaded.length })"
  >
    <LetterIcon
      :sealed="!newest.readAt"
      :size="26"
    />
    <span class="num absolute top-0 -left-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-bold text-parchment-card">{{ loaded.length }}</span>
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
      :size="26"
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
