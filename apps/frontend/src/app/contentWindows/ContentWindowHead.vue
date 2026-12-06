<script setup lang="ts">
/** Head of a pinned window: the kind's symbol, the kind and the content's name; its buttons on the right (slot). */
import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";

defineProps<{ icon: IconName; kind: string; name: string }>();
</script>

<template>
  <div class="flex items-center gap-2.5">
    <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-parchment-sunk text-brand">
      <Icon
        :name="icon"
        :size="20"
      />
    </span>
    <div class="min-w-0 flex-1">
      <p class="meta leading-tight">
        {{ kind }}
      </p>
      <h2 class="truncate font-heading text-[1.125rem] leading-tight font-bold text-heading">
        {{ name }}
      </h2>
    </div>
    <div class="flex shrink-0 items-center">
      <slot />
    </div>
  </div>
</template>
