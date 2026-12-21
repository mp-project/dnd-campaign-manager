<script setup lang="ts">
/**
 * Falling snow over its parent (positioned, decoration only): `flakes` per 100 000 px² of the
 * parent, `tone` `snow` on navy, `frost` on parchment. On navy about every third flake is a drawn
 * crystal from the sprite (six cells of 128 px), the rest dots. Drawn on a canvas in its own frame loop, since
 * hundreds of drifting dots as elements or GSAP tweens would cost far more; it stops while the
 * parent is off screen or the tab hidden. With reduced motion the flakes stand still.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

import { useReducedMotion } from "@/core/motion/reducedMotion";

import sprite from "./assets/snowflakes.png";

const props = withDefaults(defineProps<{ flakes?: number; tone?: "snow" | "frost" }>(), { flakes: 9, tone: "snow" });

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number; alpha: number; cell: number | null };

const CELL = 128;
const CELLS = 6;

const canvas = ref<HTMLCanvasElement>();
const reduced = useReducedMotion();

let drift: Flake[] = [];
let width = 0;
let height = 0;
let color = "";
let frame = 0;
let last = 0;
let visible = false;
let resize: ResizeObserver | null = null;
let intersection: IntersectionObserver | null = null;
let crystals: HTMLImageElement | null = null;

function makeFlake(anywhere: boolean): Flake {
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -12,
    r: 0.8 + Math.random() * 1.8,
    speed: 12 + Math.random() * 26,
    sway: 6 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.35 + Math.random() * 0.5,
    cell: crystals && Math.random() < 0.35 ? Math.floor(Math.random() * CELLS) : null,
  };
}

function setUp(): void {
  const element = canvas.value;
  if (!element) return;
  const box = element.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  width = box.width;
  height = box.height;
  element.width = Math.round(width * ratio);
  element.height = Math.round(height * ratio);
  element.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
  color = getComputedStyle(element).color;
  const count = Math.round(((width * height) / 100_000) * props.flakes);
  drift = Array.from({ length: count }, () => makeFlake(true));
  draw(0);
}

function draw(seconds: number): void {
  const context = canvas.value?.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, width, height);
  context.fillStyle = color;
  for (const flake of drift) {
    flake.phase += seconds;
    flake.y += flake.speed * seconds;
    if (flake.y > height + 12) Object.assign(flake, makeFlake(false));
    const x = flake.x + Math.sin(flake.phase) * flake.sway * 0.2;
    context.globalAlpha = flake.alpha;
    if (flake.cell !== null && crystals?.complete) {
      const size = flake.r * 6;
      context.drawImage(crystals, flake.cell * CELL, 0, CELL, CELL, x - size / 2, flake.y - size / 2, size, size);
      continue;
    }
    context.beginPath();
    context.arc(x, flake.y, flake.r, 0, Math.PI * 2);
    context.fill();
  }
}

function tick(now: number): void {
  const seconds = last ? Math.min((now - last) / 1000, 0.1) : 0;
  last = now;
  draw(seconds);
  frame = requestAnimationFrame(tick);
}

function run(): void {
  const wanted = visible && !document.hidden && !reduced.value;
  if (wanted && !frame) {
    last = 0;
    frame = requestAnimationFrame(tick);
  } else if (!wanted && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

onMounted(() => {
  const element = canvas.value;
  if (!element) return;
  if (props.tone === "snow") {
    crystals = new Image();
    crystals.src = sprite;
  }
  resize = new ResizeObserver(() => setUp());
  resize.observe(element);
  intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    run();
  });
  intersection.observe(element);
  document.addEventListener("visibilitychange", run);
});

watch(reduced, run);

onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  resize?.disconnect();
  intersection?.disconnect();
  document.removeEventListener("visibilitychange", run);
});
</script>

<template>
  <canvas
    ref="canvas"
    class="pointer-events-none absolute inset-0 size-full"
    :class="tone === 'snow' ? 'text-snow' : 'text-frost'"
    aria-hidden="true"
  />
</template>
