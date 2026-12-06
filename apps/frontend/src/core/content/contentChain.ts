import { computed, type ComputedRef, inject, type InjectionKey, type MaybeRefOrGetter, provide, toValue } from "vue";

/**
 * The chain of open content a reference comes from (decision of 06.12.): the dialog of a list, the
 * peek opened from it, a peek in that, or a pinned window. Every frame showing content appends its
 * asset (`provideContentChain`); a peek remembers the chain it was opened from. A reference to
 * content already open in the chain ("aus Drachenblütiger" in a feature opened from that species)
 * is plain text, or it would open the same content again on top (`useContentOpener().canOpen`).
 */
const CHAIN: InjectionKey<ComputedRef<readonly string[]>> = Symbol("contentChain");
const EMPTY = computed<readonly string[]>(() => []);

export function useContentChain(): ComputedRef<readonly string[]> {
  return inject(CHAIN, EMPTY);
}

/** Appends the frame's content (an asset id, or the whole chain a peek remembered) to the chain of what is inside. */
export function provideContentChain(own: MaybeRefOrGetter<string | null | undefined | readonly string[]>): ComputedRef<readonly string[]> {
  const parent = useContentChain();
  const chain = computed(() => {
    const value = toValue(own);
    const ids = typeof value === "string" ? [value] : (value ?? []);
    return [...parent.value, ...ids.filter((id) => !parent.value.includes(id))];
  });
  provide(CHAIN, chain);
  return chain;
}
