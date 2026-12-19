<script setup lang="ts">
/**
 * The one way to show loading: `loading` true → after a moment the `#skeleton` slot (the module's
 * template built from `Skeleton`), then the content. The area is `aria-busy` while loading and says
 * "loading" once (polite). No flash on fast answers, no flicker right after (`useSkeletonPhase`).
 * Wrap the whole `v-if` chain of a view (error, empty, content) as the default slot; where the chain
 * is hard to wrap, `<SkeletonSwitch v-if="pending" loading>` with only `#skeleton` works too (without
 * the minimum time).
 */
import { ref } from "vue";

import { useAppI18n } from "@/core/i18n";
import { useSkeletonMotion } from "@/core/motion/useSkeletonMotion";
import { useSkeletonPhase } from "@/core/ui/skeleton";

const props = defineProps<{ loading: boolean; label?: string }>();
defineSlots<{ default?(): unknown; skeleton(): unknown }>();
const { t } = useAppI18n();
const phase = useSkeletonPhase(() => props.loading);
const area = ref<HTMLElement>();
useSkeletonMotion(phase, area);
</script>

<template>
  <div
    v-if="phase !== 'content'"
    ref="area"
    :aria-busy="true"
  >
    <span
      class="sr-only"
      role="status"
    >{{ label ?? t("common.states.loading") }}</span>
    <slot
      v-if="phase === 'skeleton'"
      name="skeleton"
    />
  </div>
  <slot v-else />
</template>
