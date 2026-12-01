<script setup lang="ts">
/**
 * Nothing to show yet: domain icon, a short title, what to do, and the action that helps (slot
 * `action`, usually the page's primary action, e.g. "Notiz erstellen"). `compact` for a filter
 * that found nothing (no title needed). Extra lines go into the default slot.
 */
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";

defineProps<{ icon?: IconName; title?: string; text?: string; compact?: boolean }>();
defineSlots<{ default?(): unknown; action?(): unknown }>();
</script>

<template>
  <section
    class="card-sunk flex flex-col items-center gap-3 text-center"
    :class="compact ? 'p-6' : 'p-8'"
  >
    <Icon
      v-if="icon"
      :name="icon"
      :size="compact ? 32 : 48"
      class="text-ink-3"
    />
    <h2
      v-if="title"
      class="section-title"
    >
      {{ title }}
    </h2>
    <p
      v-if="text"
      class="max-w-xl text-ink-2"
    >
      {{ text }}
    </p>
    <slot />
    <slot name="action" />
  </section>
</template>
