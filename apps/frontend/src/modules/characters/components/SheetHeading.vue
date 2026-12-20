<script setup lang="ts">
/** A heading on the sheet: icon, title and a gold line running out; the slot stands at its end. */
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";

defineProps<{ icon: IconName; title: string }>();
defineSlots<{ default?(): unknown }>();
</script>

<template>
  <div class="flex items-center gap-2.5">
    <Icon
      :name="icon"
      :size="22"
      class="text-gold"
    />
    <h3 class="font-heading text-[1.125rem] font-bold text-brand">
      {{ title }}
    </h3>
    <span
      class="h-px min-w-4 flex-1 bg-linear-to-r from-gold/70 to-transparent"
      aria-hidden="true"
    />
    <slot />
  </div>
</template>
