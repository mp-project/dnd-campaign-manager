<script setup lang="ts">
/**
 * A small letter: unread closed with a wax seal, read opened without one. The envelope is navy with
 * a golden edge, so it stands out on the parchment it lies on.
 */
withDefaults(defineProps<{ sealed?: boolean; size?: number }>(), { sealed: false, size: 46 });
</script>

<template>
  <svg
    :width="size"
    :height="size * 0.78"
    viewBox="0 0 46 36"
    aria-hidden="true"
    class="shrink-0 drop-shadow-sm"
  >
    <template v-if="sealed">
      <rect
        x="1.5"
        y="4"
        width="43"
        height="30"
        rx="2.5"
        fill="var(--color-navy-900)"
        stroke="var(--color-gold)"
        stroke-width="1.5"
      />
      <path
        d="M2.5 5.5 23 21 43.5 5.5"
        fill="none"
        stroke="var(--color-gold-light)"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path
        d="M2.5 33 17 19.5M43.5 33 29 19.5"
        fill="none"
        stroke="var(--color-navy-700)"
        stroke-width="1.2"
      />
      <circle
        cx="23"
        cy="21"
        r="7.2"
        fill="var(--color-primary)"
      />
      <circle
        cx="23"
        cy="21"
        r="7.2"
        fill="none"
        stroke="var(--color-primary-bright)"
        stroke-width="1"
        stroke-dasharray="2 1.4"
      />
      <circle
        cx="23"
        cy="21"
        r="4.4"
        fill="none"
        stroke="var(--color-gold-light)"
        stroke-opacity=".7"
        stroke-width=".9"
      />
      <path
        d="M20.6 23 23 18.4 25.4 23Z"
        fill="var(--color-gold-light)"
        fill-opacity=".85"
      />
    </template>
    <template v-else>
      <path
        d="M1.5 14 23 1.5 44.5 14"
        fill="var(--color-navy-800)"
        stroke="var(--color-gold)"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <rect
        x="7"
        y="5"
        width="32"
        height="20"
        rx="1"
        fill="var(--color-parchment-card)"
        stroke="var(--color-line-strong)"
        stroke-width="1"
      />
      <path
        d="M11 10h24M11 14h20M11 18h22"
        stroke="var(--color-ink-3)"
        stroke-width="1"
      />
      <path
        d="M1.5 14v18.5a1.5 1.5 0 0 0 1.5 1.5h40a1.5 1.5 0 0 0 1.5-1.5V14L23 26Z"
        fill="var(--color-navy-900)"
        stroke="var(--color-gold)"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    </template>
  </svg>
</template>
