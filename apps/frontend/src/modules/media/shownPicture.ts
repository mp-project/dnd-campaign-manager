import { computed, type ComputedRef, inject, type InjectionKey, type MaybeRefOrGetter, provide, toValue } from "vue";

const SHOWN: InjectionKey<ComputedRef<string | null>> = Symbol("shownPicture");

/** Says that a frame around content shows this file large already, so the content inside leaves it out. */
export function provideShownPicture(mediaId: MaybeRefOrGetter<string | null | undefined>): void {
  provide(
    SHOWN,
    computed(() => toValue(mediaId) ?? null),
  );
}

/** The file the frame around shows already; null without such a frame. */
export function useShownPicture(): ComputedRef<string | null> {
  return inject(SHOWN, () => computed(() => null), true);
}
