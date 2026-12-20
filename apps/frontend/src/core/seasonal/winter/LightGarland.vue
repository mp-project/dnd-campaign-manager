<script setup lang="ts">
/**
 * A string of small warm lights hanging below its parent's lower edge, decoration only. Every
 * other light glows while its neighbours dim; with reduced motion they all stay lit. It lies above
 * the pages' sticky bars (up to `z-25`) but below pinned windows (`z-30`), drawers and overlays.
 */

const id = `garland-${Math.random().toString(36).slice(2, 8)}`;
</script>

<template>
  <svg
    class="garland pointer-events-none absolute inset-x-0 top-full z-26 h-3.5 w-full"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <pattern
        :id="`${id}-cord`"
        width="56"
        height="14"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 2Q28 10 56 2"
          fill="none"
          stroke="var(--color-navy-line)"
          stroke-width="1"
        />
      </pattern>
      <pattern
        :id="`${id}-warm`"
        width="56"
        height="14"
        patternUnits="userSpaceOnUse"
      >
        <ellipse
          cx="14"
          cy="7.5"
          rx="2"
          ry="2.8"
          fill="var(--color-lantern)"
        />
        <ellipse
          cx="42"
          cy="7.5"
          rx="2"
          ry="2.8"
          fill="var(--color-lantern)"
        />
      </pattern>
      <pattern
        :id="`${id}-berry`"
        width="56"
        height="14"
        patternUnits="userSpaceOnUse"
      >
        <ellipse
          cx="28"
          cy="9.5"
          rx="2"
          ry="2.8"
          fill="var(--color-holly-berry)"
        />
      </pattern>
    </defs>
    <rect
      width="100%"
      height="100%"
      :fill="`url(#${id}-cord)`"
    />
    <rect
      class="garland-warm"
      width="100%"
      height="100%"
      :fill="`url(#${id}-warm)`"
    />
    <rect
      class="garland-berry"
      width="100%"
      height="100%"
      :fill="`url(#${id}-berry)`"
    />
  </svg>
</template>

<style scoped>
.garland-warm {
  filter: drop-shadow(0 0 0.15rem var(--color-lantern));
  animation: garland-glow 3.2s ease-in-out infinite;
}
.garland-berry {
  animation: garland-glow 3.2s ease-in-out -1.6s infinite;
}
@keyframes garland-glow {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
</style>
