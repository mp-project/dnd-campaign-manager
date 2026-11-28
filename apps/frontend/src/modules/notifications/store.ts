import { defineStore } from "pinia";
import { reactive, ref } from "vue";

import type { Letter } from "./api";

/**
 * Letter state of this tab: the letter open in the dialog (stack, inbox and dialog share it), and
 * which letters are ready to show (what they are about is loaded, `ready.ts`).
 */
export const useLetterStore = defineStore("letters", () => {
  const open = ref<Letter | null>(null);
  const ready = reactive(new Set<string>());

  function show(letter: Letter): void {
    open.value = letter;
  }

  function close(): void {
    open.value = null;
  }

  const isReady = (id: string) => ready.has(id);
  const markReady = (id: string) => void ready.add(id);

  return { open, show, close, isReady, markReady };
});
