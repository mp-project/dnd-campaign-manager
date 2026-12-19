<script setup lang="ts">
/**
 * One pinned window (desktop). Docked: a card in the column on the right. Dragged at its head or
 * resized at its corner it floats freely (fixed in the browser window, not remembered); "Andocken"
 * puts it back. The corner only shows while it floats; in the column the width is fixed. Without a
 * mouse, "Frei verschieben" floats it beside the column. Inside, its own content is the chain
 * (`provideContentChain`), so nothing in it links back to itself. Content the viewer can't use
 * (any more) unpins the window with a note.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";

import CloseButton from "@/components/base/CloseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import { provideContentChain } from "@/core/content/contentChain";
import { contentGone, type ContentView, useContentOfAsset } from "@/core/content/contentPeek";
import { DOCK_WIDTH, type PinnedRect, type PinnedWindow, usePinnedContent } from "@/core/content/pinnedContent";
import { useAppI18n } from "@/core/i18n";
import type { IconName } from "@/components/base/iconNames";
import LanguageVersionSwitch from "@/modules/import-export/components/LanguageVersionSwitch.vue";

import ContentWindowHead from "./ContentWindowHead.vue";

const props = defineProps<{
  campaignId: string;
  window: PinnedWindow;
  view: ContentView;
  icon: IconName;
  kind: string;
  name: string;
}>();
const emit = defineEmits<{ missing: [] }>();

const { t } = useAppI18n();
const pins = usePinnedContent();
const box = ref<HTMLElement>();
provideContentChain(() => props.window.assetId);
const found = useContentOfAsset(() => props.campaignId, () => props.window.assetId, () => props.view);
watch(
  () => contentGone(found),
  (missing) => {
    if (missing) emit("missing");
  },
  { immediate: true },
);

/** Keeps the window inside the browser window, its head always within reach. */
function fit(rect: PinnedRect): PinnedRect {
  const width = Math.min(Math.max(rect.width, 300), window.innerWidth - 16);
  const height = Math.min(Math.max(rect.height, 220), window.innerHeight - 16);
  return {
    x: Math.min(Math.max(rect.x, 8), window.innerWidth - width - 8),
    y: Math.min(Math.max(rect.y, 8), window.innerHeight - height - 8),
    width,
    height,
  };
}

/** Ends the drag in progress, if any: on release, and when the window goes while it is dragged. */
let stopFollowing: (() => void) | null = null;

/** Follows the pointer until it is released (pointer events instead of HTML drag and drop: touch and pen too). */
function follow(move: (event: PointerEvent) => void): void {
  stopFollowing?.();
  const end = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    stopFollowing = null;
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  stopFollowing = end;
}

onBeforeUnmount(() => stopFollowing?.());

function drag(event: PointerEvent): void {
  if (event.button !== 0 || (event.target as HTMLElement).closest("button, a") || !box.value) return;
  const rect = box.value.getBoundingClientRect();
  const start = { x: event.clientX, y: event.clientY };
  const offset = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  const width = props.window.floating?.width ?? rect.width;
  const height = props.window.floating?.height ?? Math.min(rect.height, 520);
  // Docked windows come loose only after a few pixels, so a click on the head stays a click.
  let moved = Boolean(props.window.floating);
  pins.toFront(props.window.key);
  follow((move) => {
    if (!moved && Math.hypot(move.clientX - start.x, move.clientY - start.y) < 8) return;
    moved = true;
    move.preventDefault();
    pins.float(props.window.key, fit({ x: move.clientX - offset.x, y: move.clientY - offset.y, width, height }));
  });
}

function resize(event: PointerEvent): void {
  event.preventDefault();
  if (!box.value) return;
  const rect = box.value.getBoundingClientRect();
  const start = { x: event.clientX, y: event.clientY };
  follow((move) =>
    pins.float(
      props.window.key,
      fit({ x: rect.left, y: rect.top, width: rect.width + move.clientX - start.x, height: rect.height + move.clientY - start.y }),
    ),
  );
}

/** Without dragging: floats beside the column. */
function floatBeside(): void {
  if (!box.value) return;
  const rect = box.value.getBoundingClientRect();
  pins.float(props.window.key, fit({ x: rect.left - DOCK_WIDTH - 40, y: rect.top, width: rect.width, height: Math.min(rect.height, 520) }));
}

const placement = computed(() => {
  const floating = props.window.floating;
  if (!floating) return undefined;
  return { left: `${floating.x}px`, top: `${floating.y}px`, width: `${floating.width}px`, height: `${floating.height}px`, zIndex: 60 + props.window.z };
});
</script>

<template>
  <section
    ref="box"
    :aria-label="name"
    class="flex flex-col rounded-card border-2 border-gold bg-parchment-card shadow-drawer"
    :class="window.floating ? 'fixed' : 'relative max-h-[70vh] shrink-0'"
    :style="placement"
    @pointerdown="pins.toFront(window.key)"
  >
    <div
      class="cursor-grab touch-none border-b border-line px-3 py-2 select-none active:cursor-grabbing"
      :title="t('common.pinned.drag')"
      @pointerdown="drag"
    >
      <ContentWindowHead
        :icon="icon"
        :kind="kind"
        :name="name"
      >
        <LanguageVersionSwitch
          :campaign-id="campaignId"
          :asset-id="window.assetId"
          size="sm"
          :choose="(assetId) => pins.switchTo(window.key, assetId)"
        />
        <IconButton
          v-if="window.floating"
          icon="ui-andocken"
          size="sm"
          :label="t('common.pinned.dock')"
          @click="pins.dock(window.key)"
        />
        <IconButton
          v-else
          icon="aktion-verschieben"
          size="sm"
          :label="t('common.pinned.float')"
          @click="floatBeside"
        />
        <IconButton
          icon="ui-minus"
          size="sm"
          :label="t('common.pinned.minimize')"
          @click="pins.minimize(window.key)"
        />
        <CloseButton
          size="sm"
          :label="t('common.pinned.close', { name })"
          @click="pins.unpin(window.key)"
        />
      </ContentWindowHead>
    </div>
    <div class="scroll-thin-light min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <component
        :is="view.body"
        v-if="found.data.value"
        :campaign-id="campaignId"
        v-bind="{ [view.idProp]: found.data.value.id }"
      />
    </div>
    <button
      v-if="window.floating"
      type="button"
      :aria-label="t('common.pinned.resize')"
      :title="t('common.pinned.resize')"
      class="absolute right-0 bottom-0 size-5 cursor-nwse-resize touch-none text-gold"
      @pointerdown="resize"
    >
      <svg
        viewBox="0 0 20 20"
        class="size-full"
        aria-hidden="true"
      ><path
        d="M18 8v10H8M18 13v5h-5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
      /></svg>
    </button>
  </section>
</template>
