<script setup lang="ts">
/**
 * Surfaces to pan and zoom (maps, boards, room pictures): the surface itself, its zoom bar and its
 * overview. Pins are module parts (locations) and use `useCanvasDrag`.
 */
import { reactive, ref } from "vue";

import MiniMap from "@/components/canvas/MiniMap.vue";
import PanZoomCanvas from "@/components/canvas/PanZoomCanvas.vue";
import ZoomBar from "@/components/canvas/ZoomBar.vue";
import { useCanvasDrag } from "@/components/canvas/canvasDrag";

import ShowcaseComponent from "./ShowcaseComponent.vue";
import ShowcaseSection from "./ShowcaseSection.vue";
import ShowcaseVariant from "./ShowcaseVariant.vue";

const W = 1600;
const H = 1000;
const surface = ref<InstanceType<typeof PanZoomCanvas> | null>(null);
const dot = reactive({ x: 0.4, y: 0.5 });
const drag = useCanvasDrag(
  () => surface.value?.view.k ?? 1,
  (dx, dy) => {
    dot.x = Math.min(1, Math.max(0, dot.x + dx / W));
    dot.y = Math.min(1, Math.max(0, dot.y + dy / H));
  },
);
const points = [{ x: 0.2, y: 0.3 }, { x: 0.7, y: 0.6 }, dot];
</script>

<template>
  <ShowcaseSection
    id="canvas"
    title="Flächen"
    description="Begrenzte Flächen zum Verschieben und Zoomen; Bild und Marker teilen eine Transformation."
  >
    <ShowcaseComponent
      name="PanZoomCanvas"
      description="Ziehen verschiebt, Strg/⌘ + Mausrad oder zwei Finger zoomen; pageScroll lässt das Mausrad die Seite scrollen; grid zeigt ein Punktraster; der rote Punkt lässt sich ziehen (useCanvasDrag)"
    >
      <ShowcaseVariant
        label="Mit Raster, Zoomleiste und Übersicht"
        wide
      >
        <PanZoomCanvas
          ref="surface"
          :world-width="W"
          :world-height="H"
          grid
          page-scroll
          class="h-80 w-full rounded-control border border-gold bg-parchment-sunk"
        >
          <template #default>
            <div class="absolute inset-0 rounded-card border border-dashed border-gold/60" />
            <button
              type="button"
              class="absolute size-8 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full bg-brand"
              :style="{ left: `${dot.x * W}px`, top: `${dot.y * H}px` }"
              aria-label="Punkt"
              v-bind="drag"
            />
          </template>
          <template #overlay>
            <ZoomBar
              :target="surface"
              class="absolute bottom-3 left-3"
            />
            <MiniMap
              :target="surface"
              :world-width="W"
              :world-height="H"
              :points="points"
              class="absolute right-3 bottom-3"
            />
          </template>
        </PanZoomCanvas>
      </ShowcaseVariant>
    </ShowcaseComponent>
    <ShowcaseComponent
      name="ZoomBar"
      description="− / Stufe (relativ zur eingepassten Ansicht) / + / Einpassen; liegt im Overlay der Fläche"
    >
      <ShowcaseVariant label="Oben verbunden">
        <ZoomBar :target="surface" />
      </ShowcaseVariant>
    </ShowcaseComponent>
    <ShowcaseComponent
      name="MiniMap"
      description="Übersicht mit Punkten und dem sichtbaren Ausschnitt; ein Klick zentriert dort; ein Bild kommt über den Slot"
    >
      <ShowcaseVariant label="Oben verbunden">
        <MiniMap
          :target="surface"
          :world-width="W"
          :world-height="H"
          :points="points"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>
  </ShowcaseSection>
</template>
