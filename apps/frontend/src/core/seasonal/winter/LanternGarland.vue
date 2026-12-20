<script setup lang="ts">
/**
 * A pine bough with lanterns hanging below its parent's lower edge (the public pages' navigation),
 * decoration only. A drawn tile, repeated along the edge.
 */
import lanterns from "./assets/lantern-garland.webp";
</script>

<template>
  <div
    class="pointer-events-none absolute inset-x-0 top-full -mt-1 h-8 bg-repeat-x"
    :style="{ backgroundImage: `url(${lanterns})`, backgroundSize: 'auto 100%' }"
    aria-hidden="true"
  />
</template>
