import { computed, type ComputedRef, shallowRef, watch } from "vue";

import { logger } from "@/core/log";

import { useReducedMotion } from "../reducedMotion";
import { type MotionEffect, motionConfig } from "./config";
import type { FlowEngine } from "./flow";

const engine = shallowRef<FlowEngine | null>(null);
const reduced = useReducedMotion();
let loading: Promise<void> | null = null;

/** Loads the flow effects (with GSAP, a chunk of its own). Without them the plain style stays. */
export function loadMotion(): Promise<void> {
  loading ??= import("./flow")
    .then((module) => {
      engine.value = module.createFlowEngine();
    })
    .catch((error: unknown) => {
      loading = null;
      logger.warn("Motion effects couldn't be loaded", { error });
    });
  return loading;
}

/** Loads the effects once the page stands, and not at all while reduced motion is asked for. */
export function installMotion(): void {
  const idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback : (run: () => void) => setTimeout(run, 200);
  watch(
    reduced,
    (isReduced) => {
      if (!isReduced && motionConfig.style === "flow") idle(() => void loadMotion());
    },
    { immediate: true },
  );
}

/**
 * The effects, if `effect` may move right now: flow style, not switched off, no reduced motion,
 * loaded. `null` means: change without it (the plain style or at once). Reactive.
 */
export function flowFor(effect: MotionEffect): FlowEngine | null {
  if (motionConfig.style !== "flow" || reduced.value || motionConfig.off.includes(effect)) return null;
  return engine.value;
}

export function useFlow(effect: () => MotionEffect): ComputedRef<FlowEngine | null> {
  return computed(() => flowFor(effect()));
}

let savedAt = 0;

/** An editor closed after storing its input: the list behind it points out what changed. */
export function announceSaved(): void {
  savedAt = performance.now();
}

/** Whether something was stored within the last moments (`announceSaved`). */
export function savedRecently(withinMs = 2500): boolean {
  return savedAt > 0 && performance.now() - savedAt < withinMs;
}
