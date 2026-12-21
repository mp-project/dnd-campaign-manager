<script setup lang="ts">
/**
 * End of the navigation: a vignette (line drawing, decorative) fitting the open page, a golden rule
 * and its quote as real text (`navVignettes.ts`: chosen at random whenever the page's navigation
 * entry changes). A new one comes in with one of three transitions (crossfade, the lines drawing
 * themselves, a drift sideways), not the same twice in a row. It waits until the navigation has
 * settled for a moment, and while a transition runs only the latest choice waits, so quick
 * switching skips the ones in between. With reduced motion it is swapped at once.
 * `page`/`theme` fix where it is, `vignette` one vignette with its first quote (both for the showcase).
 */
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from "vue";

import { useAppI18n } from "@/core/i18n";
import { gsap, motionDuration, motionEase } from "@/core/motion/gsap";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { useNavigation } from "@/core/navigation/navigation";

import {
  pageOfEntry,
  SEASON_VIGNETTES,
  themeOfSection,
  useNavVignette,
  type VignetteChoice,
  VIGNETTES,
  type VignetteTheme,
} from "./navVignettes";

const props = defineProps<{ page?: string; theme?: VignetteTheme; vignette?: string }>();

type TransitionStyle = "fade" | "draw" | "drift";
const STYLES: readonly TransitionStyle[] = ["fade", "draw", "drift"];
/** How long the navigation has to stay put before the vignette changes (seconds). */
const SETTLE = 0.35;

const { t } = useAppI18n();
const { activeId, activeSection } = useNavigation();
const reduced = useReducedMotion();
const chosen = useNavVignette(() => ({
  page: props.page ?? pageOfEntry(activeId.value),
  theme: props.theme ?? themeOfSection(activeSection.value),
}));
const fixed = computed(() =>
  [...VIGNETTES, ...Object.values(SEASON_VIGNETTES).flat()].find((entry) => entry.id === props.vignette),
);
const wanted = computed<VignetteChoice>(() => (fixed.value ? { vignette: fixed.value, quote: fixed.value.quotes[0]! } : chosen.value));

/** What is on screen; follows `wanted` through the transitions. */
const shown = shallowRef<VignetteChoice>(wanted.value);
const root = ref<HTMLElement>();

let settle: gsap.core.Tween | null = null;
let running: gsap.core.Timeline | null = null;
let lastStyle: TransitionStyle | null = null;
let alive = true;

const same = (a: VignetteChoice, b: VignetteChoice) => a.vignette.id === b.vignette.id && a.quote === b.quote;

function schedule(): void {
  settle?.kill();
  settle = gsap.delayedCall(SETTLE, () => void swap());
}

watch(wanted, () => {
  // A running transition looks again when it ends; only the latest choice counts then.
  if (!running) schedule();
});

function pickStyle(): TransitionStyle {
  const others = STYLES.filter((style) => style !== lastStyle);
  lastStyle = others[Math.floor(Math.random() * others.length)] ?? "fade";
  return lastStyle;
}

function parts(element: HTMLElement) {
  const all = (selector: string) => Array.from(element.querySelectorAll<SVGElement | HTMLElement>(selector));
  return { strokes: all(".v-stroke"), dashed: all(".v-dashed"), fills: all(".v-fill"), rule: all(".v-rule"), quote: all(".v-quote") };
}

function leave(element: HTMLElement, style: TransitionStyle): gsap.core.Timeline {
  const fast = motionDuration("fast");
  const timeline = gsap.timeline({ defaults: { duration: fast, ease: motionEase("standard") } });
  if (style === "fade") timeline.to(element, { autoAlpha: 0, y: -6 });
  else if (style === "drift") timeline.to(element, { autoAlpha: 0, x: -24, ease: motionEase("in-out") });
  else {
    const { strokes, dashed, fills, rule, quote } = parts(element);
    timeline.to([...fills, ...dashed, ...quote, ...rule], { opacity: 0 }, 0);
    if (strokes.length) timeline.to(strokes, { opacity: 0, stagger: 0.02 }, 0);
  }
  return timeline;
}

function enter(element: HTMLElement, style: TransitionStyle): gsap.core.Timeline {
  const { strokes, dashed, fills, rule, quote } = parts(element);
  // Elements Vue kept from the drawing before still carry its inline styles.
  gsap.set([element, ...strokes, ...dashed, ...fills, ...rule, ...quote], { clearProps: "all" });
  const base = motionDuration("base");
  const timeline = gsap.timeline({ defaults: { duration: base, ease: motionEase("out") } });
  if (style === "fade") timeline.fromTo(element, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0 });
  else if (style === "drift") timeline.fromTo(element, { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0 });
  else {
    // Drawings without dashed trails or fills leave those lists empty; GSAP warns about empty targets.
    timeline
      .fromTo(
        strokes,
        { strokeDasharray: 1, strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: motionDuration("slow") * 1.6, stagger: 0.08, ease: motionEase("in-out") },
        0,
      )
      .fromTo(rule, { scaleX: 0 }, { scaleX: 1 }, 0.15)
      .fromTo(quote, { opacity: 0, y: 4 }, { opacity: 1, y: 0 }, 0.25);
    const shapes = [...fills, ...dashed];
    if (shapes.length) timeline.fromTo(shapes, { opacity: 0 }, { opacity: 1, duration: motionDuration("slow") }, ">-0.3");
    timeline.set(strokes, { clearProps: "strokeDasharray,strokeDashoffset" });
  }
  return timeline;
}

async function swap(): Promise<void> {
  settle = null;
  const next = wanted.value;
  if (same(next, shown.value)) return;
  const element = root.value;
  if (reduced.value || !element) {
    shown.value = next;
    return;
  }
  const style = pickStyle();
  running = leave(element, style);
  await running;
  if (!alive) return;
  shown.value = wanted.value;
  await nextTick();
  running = enter(element, style);
  await running;
  running = null;
  if (alive && !same(wanted.value, shown.value)) schedule();
}

onBeforeUnmount(() => {
  alive = false;
  settle?.kill();
  running?.kill();
});
</script>

<template>
  <div
    ref="root"
    class="flex flex-col items-center px-6 pt-4 pb-6 text-center"
    :data-vignette="shown.vignette.id"
  >
    <svg
      class="text-mist"
      width="200"
      height="66"
      viewBox="0 0 240 80"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        v-for="(d, index) in shown.vignette.drawing.fills ?? []"
        :key="`fill-${index}`"
        class="v-fill"
        :d="d"
        fill="currentColor"
        fill-opacity=".14"
        stroke="none"
      />
      <path
        v-for="(d, index) in shown.vignette.drawing.lines"
        :key="`line-${index}`"
        class="v-stroke"
        :d="d"
        pathLength="1"
        stroke-width="1.6"
      />
      <path
        v-for="(d, index) in shown.vignette.drawing.details ?? []"
        :key="`detail-${index}`"
        class="v-stroke"
        :d="d"
        pathLength="1"
        stroke-width="1.2"
      />
      <path
        v-for="(d, index) in shown.vignette.drawing.dashed ?? []"
        :key="`dashed-${index}`"
        class="v-dashed"
        :d="d"
        stroke-width="1.2"
        stroke-dasharray="3 4"
      />
    </svg>
    <span
      class="v-rule my-3 h-px w-12 bg-gold-light"
      aria-hidden="true"
    />
    <p class="v-quote font-serif text-[0.9375rem] leading-snug whitespace-pre-line text-parchment/90 italic">
      {{ t(shown.quote) }}
    </p>
  </div>
</template>
