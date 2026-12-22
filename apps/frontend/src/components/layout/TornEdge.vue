<script setup lang="ts">
/**
 * A torn paper edge between two sections of a public page, in the colour of the section it belongs
 * to: `navy` or `parchment`. `at="below"` hangs it from the lower edge of its section into the next
 * one, `at="above"` lets it rise from the upper edge into the one before. The section positions
 * itself (`relative`), must not clip vertically and lies above its neighbour (`z-10`). `flip`
 * mirrors the tear, so two edges on one page don't repeat. Phones see a part of the strip, so the
 * tear keeps its size.
 */
import navyEdge from "./assets/edge-navy.webp";
import parchmentEdge from "./assets/edge-parchment.webp";

withDefaults(defineProps<{ tone: "navy" | "parchment"; at: "above" | "below"; flip?: boolean }>(), { flip: false });

const EDGES = { navy: navyEdge, parchment: parchmentEdge } as const;
</script>

<template>
  <img
    :src="EDGES[tone]"
    alt=""
    aria-hidden="true"
    decoding="async"
    class="torn-edge"
    :class="[`is-${at}`, flip && 'is-flipped']"
  >
</template>

<style scoped>
.torn-edge {
  --edge-mirror: 1;
  --edge-turn: 1;
  position: absolute;
  left: 50%;
  z-index: 1;
  width: max(100%, 1100px);
  max-width: none;
  height: auto;
  pointer-events: none;
  transform: translateX(-50%) scale(var(--edge-mirror), var(--edge-turn));
}
.is-below {
  top: calc(100% - 2px);
}
.is-above {
  --edge-turn: -1;
  bottom: calc(100% - 2px);
}
.is-flipped {
  --edge-mirror: -1;
}
</style>
