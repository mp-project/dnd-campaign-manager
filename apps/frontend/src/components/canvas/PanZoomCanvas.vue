<script setup lang="ts">
/**
 * A bounded surface to pan and zoom (maps, boards, room pictures). Everything in the default slot is
 * placed in world coordinates (`worldWidth` × `worldHeight`) and shares one transform, so a picture
 * and its pins move together; the `overlay` slot stays fixed above it (zoom bar, minimap).
 *
 * Handling: dragging pans (pointer capture only after 4 px, so clicks on pins still work);
 * Ctrl/⌘ + wheel or a pinch zooms. With `pageScroll` (a map in the middle of a scrolling page) the
 * wheel and one finger scroll the page and a short hint says how to move the map instead; otherwise
 * the wheel pans. Elements marked `data-no-pan` (and controls) never start a pan.
 */
import { onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";

import { useAppI18n } from "@/core/i18n";

const props = withDefaults(
  defineProps<{
    worldWidth: number;
    worldHeight: number;
    minZoom?: number;
    maxZoom?: number;
    /** A dotted grid behind the world (a surface without picture). */
    grid?: boolean;
    pageScroll?: boolean;
  }>(),
  { minZoom: 0.2, maxZoom: 3, grid: false, pageScroll: false },
);

const { t } = useAppI18n();
const view = reactive({ x: 0, y: 0, k: 1 });
/** The zoom of the fitted view, so zoom levels can be shown relative to it. */
const baseK = ref(1);
/** The size of the surface on screen, for a minimap's frame. */
const size = reactive({ width: 0, height: 0 });
const root = ref<HTMLElement | null>(null);

/**
 * The surface's inner box on screen (inside its border, where the world is drawn and positioned):
 * a border given by a class would otherwise shift and clip the world by its width.
 */
function boxOf(element: HTMLElement): { left: number; top: number; width: number; height: number } {
  const rect = element.getBoundingClientRect();
  return { left: rect.left + element.clientLeft, top: rect.top + element.clientTop, width: element.clientWidth, height: element.clientHeight };
}
function innerBox(): ReturnType<typeof boxOf> | undefined {
  return root.value ? boxOf(root.value) : undefined;
}

/** Shows the whole world, centred. */
function fit(): void {
  const box = innerBox();
  if (!box?.width || !box.height) return;
  Object.assign(size, { width: box.width, height: box.height });
  const k = Math.min(box.width / props.worldWidth, box.height / props.worldHeight);
  baseK.value = k;
  Object.assign(view, { k, x: (box.width - props.worldWidth * k) / 2, y: (box.height - props.worldHeight * k) / 2 });
}

/** Zooms by `factor` around a point of the surface (its centre by default). */
function zoom(factor: number, cx?: number, cy?: number): void {
  const box = innerBox();
  if (!box) return;
  const x = cx ?? box.width / 2;
  const y = cy ?? box.height / 2;
  const min = Math.min(props.minZoom, baseK.value);
  const max = Math.max(props.maxZoom, baseK.value * 3);
  const k = Math.min(max, Math.max(min, view.k * factor));
  view.x = x - ((x - view.x) * k) / view.k;
  view.y = y - ((y - view.y) * k) / view.k;
  view.k = k;
}

/** A point of the screen as a share of the world (0..1 each way). */
function toWorld(clientX: number, clientY: number): { x: number; y: number } {
  const box = boxOf(root.value as HTMLElement);
  return {
    x: (clientX - box.left - view.x) / view.k / props.worldWidth,
    y: (clientY - box.top - view.y) / view.k / props.worldHeight,
  };
}

/** Brings a point (shares of the world) to the centre, zooming in by `factor`. */
function centerOn(point: { x: number; y: number }, factor = 1): void {
  const box = innerBox();
  if (!box) return;
  view.k = Math.min(Math.max(props.maxZoom, baseK.value * 3), Math.max(view.k * factor, baseK.value));
  view.x = box.width / 2 - point.x * props.worldWidth * view.k;
  view.y = box.height / 2 - point.y * props.worldHeight * view.k;
}

const hint = ref(false);
let hintTimer: ReturnType<typeof setTimeout> | undefined;

function onWheel(event: WheelEvent): void {
  const box = boxOf(root.value as HTMLElement);
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    zoom(event.deltaY < 0 ? 1.1 : 0.9, event.clientX - box.left, event.clientY - box.top);
    return;
  }
  if (props.pageScroll) {
    // The page scrolls on; a short hint says how to move the map instead.
    hint.value = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (hint.value = false), 1400);
    return;
  }
  event.preventDefault();
  view.x -= event.deltaX;
  view.y -= event.deltaY;
}

type Drag = { x: number; y: number; startX: number; startY: number; id: number; active: boolean };
let drag: Drag | null = null;
const fingers = new Map<number, { x: number; y: number }>();
let pinch: { x: number; y: number; distance: number } | null = null;

function middle() {
  const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}

function onDown(event: PointerEvent): void {
  if (event.pointerType === "touch") {
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      drag = null;
      pinch = middle();
      return;
    }
    if (props.pageScroll) return;
  }
  if ((event.target as HTMLElement).closest("button,a,input,select,textarea,[data-no-pan]")) return;
  drag = { x: event.clientX - view.x, y: event.clientY - view.y, startX: event.clientX, startY: event.clientY, id: event.pointerId, active: false };
}

function onMove(event: PointerEvent): void {
  if (fingers.has(event.pointerId)) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinch && fingers.size === 2) {
    const now = middle();
    const box = boxOf(root.value as HTMLElement);
    view.x += now.x - pinch.x;
    view.y += now.y - pinch.y;
    if (pinch.distance && now.distance) zoom(now.distance / pinch.distance, now.x - box.left, now.y - box.top);
    pinch = now;
    return;
  }
  if (!drag) return;
  if (!drag.active) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    drag.active = true;
    root.value?.setPointerCapture(drag.id);
  }
  view.x = event.clientX - drag.x;
  view.y = event.clientY - drag.y;
}

function onUp(event: PointerEvent): void {
  drag = null;
  fingers.delete(event.pointerId);
  if (fingers.size < 2) pinch = null;
}

// The surface fits itself again when its box changes size (a hidden tab shown, a phone turned):
// there is no event for that besides an observer.
let observer: ResizeObserver | undefined;
let lastSize = "";
onMounted(() => {
  fit();
  observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry?.contentRect ?? { width: 0, height: 0 };
    const size = `${Math.round(width)}x${Math.round(height)}`;
    if (width && height && size !== lastSize) {
      lastSize = size;
      fit();
    }
  });
  if (root.value) observer.observe(root.value);
});
// Another world (a map's picture loaded, another map chosen) is shown whole again.
watch(() => [props.worldWidth, props.worldHeight], () => fit());
onBeforeUnmount(() => {
  observer?.disconnect();
  clearTimeout(hintTimer);
});

defineExpose({ fit, zoom, toWorld, centerOn, view, baseK, size });
</script>

<template>
  <div
    ref="root"
    class="pan-zoom relative overflow-hidden select-none"
    :class="[grid && 'pan-zoom-grid', pageScroll ? 'touch-pan-y' : 'touch-none']"
    @wheel="onWheel"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
  >
    <div
      class="absolute top-0 left-0 origin-top-left"
      :style="{ width: `${worldWidth}px`, height: `${worldHeight}px`, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }"
    >
      <slot :zoom="view.k" />
    </div>
    <slot
      name="overlay"
      :view="view"
    />
    <Transition name="fade">
      <div
        v-if="hint"
        class="pointer-events-none absolute inset-0 flex items-center justify-center bg-navy-950/45 p-4 text-center"
      >
        <span class="rounded-control bg-navy-950/90 px-4 py-2 text-parchment shadow-soft">{{ t("common.canvas.scrollHint") }}</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.pan-zoom-grid {
  background-image: radial-gradient(circle, color-mix(in srgb, var(--color-gold) 35%, transparent) 1px, transparent 1px);
  background-size: 24px 24px;
}
</style>
