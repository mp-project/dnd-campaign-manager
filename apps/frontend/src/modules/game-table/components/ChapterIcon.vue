<script setup lang="ts">
/**
 * The icon of a chapter with how far it is loaded: faint until somebody asked for it, a running ring
 * while it loads, and a short jump with a fading ring the moment it is there.
 */
import { ref, watch } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";

import type { ChapterStatus } from "../chapters";

const props = defineProps<{ icon: IconName; status: ChapterStatus; size?: number }>();
const landed = ref(false);
watch(
  () => props.status,
  (status, before) => {
    landed.value = status === "ready" && before === "loading";
  },
);
</script>

<template>
  <span
    class="chapter-icon relative inline-flex size-8 items-center justify-center"
    :class="[`is-${status}`, landed && 'has-landed']"
  >
    <Icon
      :name="icon"
      :size="size ?? 22"
    />
  </span>
</template>

<style scoped>
.chapter-icon::after {
  position: absolute;
  inset: -3px;
  border: 2px solid transparent;
  border-radius: 9999px;
  content: "";
}
.is-idle :deep(svg) {
  opacity: 0.65;
}
.is-loading::after {
  border-top-color: var(--color-gold-light);
  border-right-color: var(--color-gold-light);
  animation: chapter-turn 800ms linear infinite;
}
.has-landed :deep(svg) {
  animation: chapter-land 520ms var(--motion-ease-spring);
}
.has-landed::after {
  border-color: var(--color-gold-light);
  animation: chapter-ring 620ms ease-out forwards;
}
@keyframes chapter-turn {
  to {
    transform: rotate(1turn);
  }
}
@keyframes chapter-land {
  0% {
    transform: scale(0.6) rotate(-14deg);
  }
  55% {
    transform: scale(1.25) rotate(6deg);
  }
  100% {
    transform: none;
  }
}
@keyframes chapter-ring {
  from {
    opacity: 1;
    transform: scale(0.7);
  }
  to {
    opacity: 0;
    transform: scale(1.5);
  }
}
:root[data-reduced-motion] .chapter-icon :deep(svg),
:root[data-reduced-motion] .chapter-icon::after {
  animation: none;
}
:root[data-reduced-motion] .has-landed::after {
  opacity: 0;
}
</style>
