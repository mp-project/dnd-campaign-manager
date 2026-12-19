<script setup lang="ts">
/**
 * A figure with icon and label without a card (AC, HP, CR). `value` is one short figure; what explains
 * it (a formula, further speeds) goes into `hint`. For dashboard figures with a card: KpiCard.
 */
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";

defineProps<{ label: string; value: string | number; icon?: IconName; hint?: string }>();
</script>

<template>
  <div class="flex min-w-0 flex-col items-center px-1 py-2 text-center">
    <span class="flex items-center gap-2 text-[0.9375rem] text-ink"><Icon
      v-if="icon"
      :name="icon"
      :size="22"
    />{{ label }}</span>
    <span class="num max-w-full font-heading text-[1.75rem] leading-tight font-bold wrap-break-word text-heading">{{ value }}</span>
    <span
      v-if="hint"
      class="meta"
    >{{ hint }}</span>
  </div>
</template>
