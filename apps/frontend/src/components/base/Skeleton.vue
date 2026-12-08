<script setup lang="ts">
/**
 * A loading placeholder in the shape of what comes: `text` (lines, the last one shorter), `heading`,
 * `block` (picture, card area; `height` or `aspect`), `circle` (avatar, icon), `chip` (badge, shell
 * chip). Parchment tone, or `navy` in the shell. A soft shimmer, still with reduced motion. Hidden
 * from screen readers: the surrounding `SkeletonSwitch` says "loading" once. Pages build their
 * module's skeleton templates from these, as big as the real content (nothing jumps when it comes).
 */
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    shape?: "text" | "heading" | "block" | "circle" | "chip";
    lines?: number;
    width?: string;
    height?: string;
    aspect?: string;
    size?: string;
    tone?: "parchment" | "navy";
  }>(),
  { shape: "text", lines: 1, width: undefined, height: undefined, aspect: undefined, size: "2.5rem", tone: "parchment" },
);

const lineWidths = computed(() =>
  Array.from({ length: props.lines }, (_, index) =>
    props.lines > 1 && index === props.lines - 1 ? "60%" : (props.width ?? "100%"),
  ),
);
</script>

<template>
  <span
    v-if="shape === 'text'"
    class="flex flex-col gap-2"
    aria-hidden="true"
  >
    <span
      v-for="(lineWidth, index) in lineWidths"
      :key="index"
      class="skeleton block h-[0.875em] rounded-full"
      :class="tone === 'navy' && 'skeleton-navy'"
      :style="{ width: lineWidth }"
    />
  </span>
  <span
    v-else
    class="skeleton block"
    :class="[
      tone === 'navy' && 'skeleton-navy',
      shape === 'circle' && 'rounded-full',
      shape === 'chip' && 'rounded-control',
      shape === 'heading' && 'h-[1.6em] rounded-control',
      shape === 'block' && 'rounded-card',
    ]"
    :style="{
      width: shape === 'circle' ? size : (width ?? (shape === 'chip' ? '8rem' : shape === 'heading' ? '60%' : '100%')),
      height: shape === 'circle' ? size : shape === 'chip' ? (height ?? '2.75rem') : height,
      aspectRatio: shape === 'block' && !height ? (aspect ?? '16 / 9') : undefined,
    }"
    aria-hidden="true"
  />
</template>
