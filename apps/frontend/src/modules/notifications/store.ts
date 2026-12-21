import { defineStore } from "pinia";
import { computed, reactive, ref } from "vue";

import type { Letter } from "./api";

/**
 * Letter state of this tab: the letter open in the dialog with the letters to leaf through (those
 * unread when it was opened), and which letters are ready to show (what they are about is loaded,
 * `ready.ts`).
 */
export const useLetterStore = defineStore("letters", () => {
  const open = ref<Letter | null>(null);
  const pile = ref<Letter[]>([]);
  const ready = reactive(new Set<string>());

  function show(letter: Letter, others: readonly Letter[] = []): void {
    open.value = letter;
    pile.value = others.some((other) => other.id === letter.id) ? [...others] : [letter, ...others];
  }

  function close(): void {
    open.value = null;
    pile.value = [];
  }

  const position = computed(() => pile.value.findIndex((letter) => letter.id === open.value?.id));

  function leaf(step: 1 | -1): void {
    open.value = pile.value[position.value + step] ?? open.value;
  }

  /** Takes the open letter off the pile and opens the next one; closes after the last. */
  function putAway(): void {
    const at = position.value;
    pile.value = pile.value.filter((letter) => letter.id !== open.value?.id);
    open.value = pile.value[at] ?? pile.value[at - 1] ?? null;
  }

  const isReady = (id: string) => ready.has(id);
  const markReady = (id: string) => void ready.add(id);

  return { open, pile, position, show, close, leaf, putAway, isReady, markReady };
});
