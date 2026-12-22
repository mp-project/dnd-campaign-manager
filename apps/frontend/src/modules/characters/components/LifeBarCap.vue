<script setup lang="ts">
/** The gold end ornament of the life bar, pointing left; `right` mirrors it. Sized by its parent. */
defineProps<{ right?: boolean }>();

const LINES = [
  { d: "M34 5H29C21 5 15 11 12 23c3 12 9 18 17 18h5", stroke: "var(--color-gold)", width: 2 },
  { d: "M34 7H29c-7 0-12 5-15 16 3 11 8 16 15 16h5", stroke: "var(--color-gold-bright)", width: 0.8 },
];
</script>

<template>
  <svg
    viewBox="0 0 34 46"
    :class="right && '-scale-x-100'"
    aria-hidden="true"
  >
    <path
      v-for="line in LINES"
      :key="line.d"
      :d="line.d"
      fill="none"
      :stroke="line.stroke"
      :stroke-width="line.width"
      stroke-linecap="round"
    />
    <path
      d="m14 8 5 6-4 4-5-5Z M14 38l5-6-4-4-5 5Z"
      fill="var(--color-gold)"
      stroke="var(--color-gold-bright)"
      stroke-width="0.7"
    />
    <path
      d="M1 23 13 14l12 9-12 9Z"
      fill="var(--color-gold)"
      stroke="var(--color-gold-bright)"
      stroke-width="1.2"
      stroke-linejoin="round"
    />
    <path
      d="M1 23 13 14l12 9-12-5Z"
      fill="var(--color-gold-bright)"
      fill-opacity="0.45"
    />
  </svg>
</template>
