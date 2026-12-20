<script setup lang="ts">
/**
 * One use of something a character spends: a cut stone, lit while it is left and dark once used.
 * Going out it flares up; refilled ones light up one after the other (`index`).
 */
withDefaults(defineProps<{ lit: boolean; index: number; tone: "brand" | "gold" | "violet"; label: string; disabled?: boolean }>(), { disabled: false });
const emit = defineEmits<{ use: [] }>();
</script>

<template>
  <button
    type="button"
    class="crystal relative size-8 rounded-control focus-visible:outline-2 focus-visible:outline-primary"
    :class="[lit ? 'is-lit' : 'is-used', `tone-${tone}`, !disabled && 'cursor-pointer']"
    :style="{ '--wait': `${lit ? Math.min(index, 12) * 60 : 0}ms` }"
    :disabled="disabled"
    :aria-label="label"
    :title="label"
    @click="emit('use')"
  >
    <svg
      viewBox="0 0 32 32"
      class="size-full overflow-visible"
      aria-hidden="true"
    >
      <path
        class="socket"
        d="M16 2 28 10v12L16 30 4 22V10Z"
      />
      <g class="stone">
        <path
          class="body"
          d="M16 4.5 26 11v10l-10 6.5L6 21V11Z"
        />
        <path
          class="light"
          d="M16 4.5 26 11l-10 4.5L6 11Z"
        />
        <path
          class="edge"
          d="M6 11l10 4.5L26 11M16 15.5v12"
        />
      </g>
    </svg>
  </button>
</template>

<style scoped>
.tone-brand {
  --stone: var(--color-primary-bright);
}
.tone-gold {
  --stone: var(--color-gold-bright);
}
.tone-violet {
  --stone: var(--color-class-warlock);
}
.socket {
  fill: var(--color-parchment-sunk);
  stroke: var(--color-gold);
  stroke-width: 1.25;
}
.stone {
  transform-origin: center;
  transition: opacity var(--motion-duration-slow) var(--motion-ease-out) var(--wait), transform var(--motion-duration-slow) var(--motion-ease-spring) var(--wait);
}
.body {
  fill: var(--stone);
}
.light {
  fill: color-mix(in srgb, var(--color-parchment-card) 42%, transparent);
}
.edge {
  fill: none;
  stroke: color-mix(in srgb, var(--color-parchment-card) 60%, transparent);
  stroke-width: 0.75;
}
.is-used .stone {
  opacity: 0;
  transform: scale(1.7);
}
.crystal {
  transition: scale var(--motion-duration-fast) var(--motion-ease-out);
}
.crystal:hover:not(:disabled) {
  scale: 1.12;
}
</style>
