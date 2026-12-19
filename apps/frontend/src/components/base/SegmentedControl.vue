<script setup lang="ts" generic="T extends string | number">
/** Segmented choice (radio group), e.g. comfortable/compact or by email/by link; `disabled` shows it read-only; options without room beside each other go to the next line. */
import Icon from "./Icon.vue";
import type { IconName } from "./iconNames";

const model = defineModel<T>();
defineProps<{ options: Array<{ value: T; label: string; icon?: IconName }>; label: string; disabled?: boolean }>();
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="label"
    :aria-disabled="disabled || undefined"
    class="flex flex-wrap gap-px overflow-hidden rounded-control border border-line bg-line"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :data-track-detail="String(option.value)"
      :aria-checked="model === option.value"
      :disabled="disabled"
      class="min-h-11 flex-auto px-3 text-[1rem] transition-colors disabled:cursor-not-allowed"
      :class="[
        model === option.value ? 'bg-primary text-parchment-card' : 'bg-parchment-card text-ink-2',
        model !== option.value && !disabled && 'hover:bg-parchment-sunk',
        disabled && 'opacity-60',
      ]"
      @click="model = option.value"
    >
      <Icon
        v-if="option.icon"
        :name="option.icon"
        :size="18"
        class="mr-1.5 inline align-[-3px]"
      />{{ option.label }}
    </button>
  </div>
</template>
