<script setup lang="ts">
/**
 * A combat value in a field of its own: the armor class on a shield, the others on a navy field with
 * their sign left of a fine gold line, the number large right of it, its unit small.
 * The number scales with the field's width (container units), long numbers a step smaller.
 */
import { computed } from "vue";

export type EmblemShape = "shield" | "heart" | "bolt" | "steps" | "cap" | "eye";

const props = defineProps<{ shape: EmblemShape; value: string }>();

const FIELDS: Record<Exclude<EmblemShape, "shield">, { outline: string; sign: string[] }> = {
  heart: {
    outline: "M36 5H132Q144 5 144 18v22c0 20-12 27-29 27H17Q3 67 3 55 3 32 14 17 22 5 36 5Z",
    sign: ["M12 21 4.7 13.8C-.1 9.1 3.1 3.2 7.8 4.5c2 .5 3.3 2 4.2 3.4.9-1.4 2.2-2.9 4.2-3.4 4.7-1.3 7.9 4.6 3.1 9.3Z"],
  },
  bolt: {
    outline: "M38 5H132Q144 5 144 18v20c0 19-9 29-29 29H15Q1 67 3 54L14 25Q21 5 38 5Z",
    sign: ["M13.8 2.6 4.6 13.2h7.1L9.8 21.4l9.6-11.2h-7.1Z"],
  },
  steps: {
    outline: "M36 5H132Q144 5 144 18v18q0 31-31 31H13Q0 67 3 53L13 24Q22 5 36 5Z",
    sign: ["M8 6h12M3 12h14M1 18h11"],
  },
  cap: {
    outline: "M38 5H132Q144 5 144 18v18q0 31-30 31H16Q2 67 2 54 2 32 14 18 24 5 38 5Z",
    sign: ["M2 9.2 12 4.5l10 4.7L12 14Z M6 11.1v5c3.4 2.8 8.6 2.8 12 0v-5M21 10v5.1"],
  },
  eye: {
    outline: "M31 5h84a30 30 0 0 1 30 30v2a30 30 0 0 1-30 30H31A30 30 0 0 1 1 37v-2A30 30 0 0 1 31 5Z",
    sign: [
      "M2 12c2.8-4.1 6.1-6.2 10-6.2s7.2 2.1 10 6.2c-2.8 4.1-6.1 6.2-10 6.2S4.8 16.1 2 12Z",
      "M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
    ],
  },
};

const field = computed(() => (props.shape === "shield" ? null : FIELDS[props.shape]));
const parts = computed(() => {
  const [number = "", ...unit] = props.value.split(/\s+/);
  return { number, unit: unit.join(" ") };
});
const size = computed(() => (parts.value.number.length >= 5 ? "is-long" : parts.value.number.length === 4 ? "is-wide" : ""));
</script>

<template>
  <span class="emblem @container relative mx-auto block aspect-[146/72] w-full max-w-[9.125rem] text-parchment-card">
    <svg
      v-if="field"
      viewBox="0 0 146 72"
      class="absolute inset-0 size-full"
      aria-hidden="true"
    >
      <path
        :d="field.outline"
        class="fill-navy-900"
      />
      <g
        transform="translate(17 24)"
        fill="none"
        stroke="var(--color-gold-bright)"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path
          v-for="line in field.sign"
          :key="line"
          :d="line"
        />
      </g>
      <path
        d="M55 19v34"
        stroke="var(--color-gold-bright)"
        stroke-opacity="0.9"
      />
    </svg>
    <svg
      v-else
      viewBox="0 0 100 100"
      class="absolute inset-y-0 left-1/2 h-full -translate-x-1/2"
      aria-hidden="true"
    >
      <path
        d="M50 4 91 15v31c0 22-12.5 39.5-41 50C21.5 85.5 9 68 9 46V15Z"
        class="fill-primary"
        stroke="var(--color-gold)"
        stroke-width="3.5"
        stroke-linejoin="round"
      />
      <path
        d="M50 7 88 17.4V46c0 20.1-11.3 36.2-38 46.5C23.3 82.2 12 66.1 12 46V17.4Z"
        fill="none"
        stroke="var(--color-gold-bright)"
        stroke-width="0.9"
        stroke-opacity="0.8"
      />
    </svg>
    <span
      class="value absolute flex items-baseline justify-center gap-[0.15em] font-heading leading-none font-semibold whitespace-nowrap tabular-nums"
      :class="[field ? 'is-field' : 'is-shield', size]"
    >{{ parts.number }}<span
      v-if="parts.unit"
      class="text-[0.64em]"
    >{{ parts.unit }}</span></span>
  </span>
</template>

<style scoped>
.emblem {
  filter: drop-shadow(0 2px 3px color-mix(in srgb, var(--color-navy-950) 25%, transparent));
}
.value {
  font-size: 21cqw;
}
.value.is-wide {
  font-size: 16cqw;
}
.value.is-long {
  font-size: 12cqw;
}
.is-field {
  inset-inline: 40% 3%;
  top: 50%;
  transform: translateY(-50%);
}
.is-shield {
  inset-inline: 0;
  top: 44%;
  transform: translateY(-50%);
}
</style>
