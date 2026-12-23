import { page, publicPage, section, showSkeleton, swapSkeleton, tab } from "./contents";
import { drag, pullIn } from "./drag";
import { fold } from "./fold";
import { captureList, count, dropLetters, reflow, shimmer } from "./lists";
import { moveMarker } from "./marker";
import { watchOrigin } from "./origin";
import { arrive, enter, giveWay, leave } from "./presence";

/**
 * The flow style ("Fluss"): things keep their identity and move from where they were. Every effect
 * with its values lives in the files next to this one; loaded by `index.ts` together with GSAP.
 */
export function createFlowEngine() {
  watchOrigin();
  return {
    enter,
    leave,
    giveWay,
    arrive,
    page,
    publicPage,
    tab,
    section,
    showSkeleton,
    swapSkeleton,
    captureList,
    reflow,
    shimmer,
    dropLetters,
    count,
    moveMarker,
    drag,
    pullIn,
    fold,
  };
}

export type FlowEngine = ReturnType<typeof createFlowEngine>;
