<script setup lang="ts">
/**
 * A pine bough with lanterns hanging below its parent's lower edge (the top bars of the public
 * pages and the app), decoration only. A drawn tile, repeated along the edge. It lies above the
 * pages' sticky bars (up to `z-25`) but below pinned windows (`z-30`), drawers and overlays.
 */
import lanterns from "./assets/lantern-garland.webp";
</script>

<template>
  <div
    class="pointer-events-none absolute inset-x-0 top-full z-26 -mt-1 h-8 bg-repeat-x"
    :style="{ backgroundImage: `url(${lanterns})`, backgroundSize: 'auto 100%' }"
    aria-hidden="true"
  />
</template>
