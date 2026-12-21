<script setup lang="ts">
/** A small card leading to a tool or template: its icon and name. */
import Icon from "@/components/base/Icon.vue";

import type { GuideLink } from "../guidePages";

defineProps<{ link: Pick<GuideLink, "name" | "icon" | "to"> }>();
</script>

<template>
  <RouterLink
    :to="link.to"
    class="guide-link card flex h-full items-center gap-3 px-4 py-3"
  >
    <span class="flex size-10 shrink-0 items-center justify-center rounded-full border border-gold bg-parchment text-brand">
      <Icon
        :name="link.icon"
        :size="20"
      />
    </span>
    <span class="font-heading text-[1.0625rem] leading-snug text-heading">{{ link.name }}</span>
  </RouterLink>
</template>

<style scoped>
.guide-link {
  transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
}
.guide-link:hover,
.guide-link:focus-visible {
  border-color: var(--color-gold);
}
</style>
