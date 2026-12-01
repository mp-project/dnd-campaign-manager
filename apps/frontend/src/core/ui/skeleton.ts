import { onBeforeUnmount, ref, watch } from "vue";

/** A skeleton appears only when loading takes longer than this (no flash on fast answers). */
export const SKELETON_DELAY_MS = 150;
/** Once shown, it stays at least this long (no flicker when the answer comes right after). */
export const SKELETON_MIN_MS = 300;

export type SkeletonPhase = "waiting" | "skeleton" | "content";

/**
 * The one rule for loading placeholders (used by `SkeletonSwitch`): while `loading` is true, first
 * nothing (`waiting`, up to `SKELETON_DELAY_MS`), then the skeleton; content as soon as loading ends,
 * unless the skeleton just appeared, then after `SKELETON_MIN_MS`.
 */
export function useSkeletonPhase(loading: () => boolean) {
  const phase = ref<SkeletonPhase>(loading() ? "waiting" : "content");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shownAt = 0;

  function clear(): void {
    if (timer) clearTimeout(timer);
    timer = undefined;
  }

  watch(
    loading,
    (isLoading) => {
      clear();
      if (isLoading) {
        if (phase.value === "skeleton") return;
        phase.value = "waiting";
        timer = setTimeout(() => {
          phase.value = "skeleton";
          shownAt = Date.now();
        }, SKELETON_DELAY_MS);
        return;
      }
      if (phase.value !== "skeleton") {
        phase.value = "content";
        return;
      }
      const rest = SKELETON_MIN_MS - (Date.now() - shownAt);
      if (rest <= 0) phase.value = "content";
      else timer = setTimeout(() => (phase.value = "content"), rest);
    },
    { immediate: true },
  );
  onBeforeUnmount(clear);
  return phase;
}
