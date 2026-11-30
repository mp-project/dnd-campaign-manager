import { type MaybeRefOrGetter, onScopeDispose, ref, type Ref, toValue, watch } from "vue";

/** How long typing pauses before a search goes out. */
export const SEARCH_DEBOUNCE_MS = 250;

/**
 * The typed term once typing pauses (trimmed), for searches that ask the server. A pause in
 * typing, not a movement: a plain timer, cleared on every keystroke and when the scope ends.
 */
export function useSettledTerm(term: MaybeRefOrGetter<string>): Ref<string> {
  const settled = ref(toValue(term).trim());
  let timer: ReturnType<typeof setTimeout> | undefined;

  watch(
    () => toValue(term),
    (value) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        settled.value = value.trim();
      }, SEARCH_DEBOUNCE_MS);
    },
  );
  onScopeDispose(() => clearTimeout(timer));

  return settled;
}

/** Lowercase without accents, so "händler" finds "Handler" (matches like the server's search). */
export function foldText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();
}
