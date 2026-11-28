import type { QueryClient } from "@tanstack/vue-query";
import { computed, type ComputedRef, type Ref, watch } from "vue";

import { letterKind } from "@/core/letters";
import { logger } from "@/core/log/logger";

import type { Letter } from "./api";
import { useLetterStore } from "./store";

/**
 * Gets what the letters are about ready (`LetterKind.prepare`) and remembers which are. A letter
 * whose preparation fails still becomes ready, so it never stays hidden; its dialog then loads
 * what it needs itself. Letters of the same kind share their queries, so a page of letters costs
 * one request per query, not one per letter.
 */
export async function prepareLetters(letters: readonly Letter[], queryClient: QueryClient): Promise<void> {
  const store = useLetterStore();

  await Promise.all(
    letters
      .filter((letter) => !store.isReady(letter.id))
      .map(async (letter) => {
        try {
          await letterKind(letter.kind)?.prepare?.(letter, queryClient);
        } catch (error) {
          logger.warn("Letter subject could not be loaded ahead", { kind: letter.kind, error });
        } finally {
          store.markReady(letter.id);
        }
      }),
  );
}

/** The loaded letters that are ready to show; prepares the others as they arrive. */
export function useReadyLetters(letters: Ref<readonly Letter[]>, queryClient: QueryClient): ComputedRef<Letter[]> {
  const store = useLetterStore();

  watch(letters, (list) => void prepareLetters(list, queryClient), { immediate: true });

  return computed(() => letters.value.filter((letter) => store.isReady(letter.id)));
}
