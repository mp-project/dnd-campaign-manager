import { nextTick, onBeforeUnmount, onUnmounted, type Ref, watch } from "vue";

import type { SkeletonPhase } from "@/core/ui/skeleton";

import { flowFor } from "./effects";

/**
 * Placeholders coming in softly and giving way to the content, for the two components that show them
 * (`SkeletonSwitch`, `DataTable`). `area` is the element around the placeholders. It also works where
 * the content isn't in the component itself (`<SkeletonSwitch v-if="pending" loading>`): whatever
 * takes its place then comes in.
 */
export function useSkeletonMotion(phase: Readonly<Ref<SkeletonPhase>>, area: Readonly<Ref<HTMLElement | undefined>>): void {
  const swap = () => (area.value ? flowFor("skeleton")?.swapSkeleton(area.value, { shown: phase.value === "skeleton" }) : undefined);

  watch(phase, (next, before) => {
    if (next === "skeleton") {
      void nextTick(() => area.value && flowFor("skeleton")?.showSkeleton(area.value));
    } else if (next === "content" && area.value) {
      const show = flowFor("skeleton")?.swapSkeleton(area.value, { shown: before === "skeleton" });
      if (show) void nextTick(show);
    }
  });

  let show: (() => void) | undefined;
  onBeforeUnmount(() => (show = swap()));
  onUnmounted(() => show?.());
}
