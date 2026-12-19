<script setup lang="ts">
/**
 * Mobile bottom bar with at most five targets: links, or `panel` targets that open the menu
 * (campaign: "content" at the groups, "more" with everything). `sealFirst` draws the first
 * target (overview) as the wing seal.
 */
import Icon from "@/components/base/Icon.vue";
import GlideMarker from "@/core/motion/GlideMarker.vue";
import type { BottomNavTarget } from "@/core/navigation/navigation";

import WingSeal from "./WingSeal.vue";

defineProps<{ targets: BottomNavTarget[]; active?: string; label: string; sealFirst?: boolean }>();
const emit = defineEmits<{ panel: [panel: "content" | "more"] }>();
</script>

<template>
  <nav
    class="shrink-0 bg-navy-950 text-parchment md:hidden"
    :aria-label="label"
  >
    <ul
      class="relative grid"
      :style="{ gridTemplateColumns: `repeat(${targets.length}, minmax(0, 1fr))` }"
    >
      <GlideMarker
        tag="li"
        class="bottom-nav-active"
        selector=".bottom-nav-active:not(.glide-marker)"
        :active="active"
      />
      <li
        v-for="(target, index) in targets"
        :key="target.id"
      >
        <button
          v-if="'panel' in target"
          type="button"
          class="relative flex h-17 w-full flex-col items-center justify-center gap-1 text-[0.875rem]"
          :class="active === target.id && 'bottom-nav-active text-gold-light'"
          @click="emit('panel', target.panel)"
        >
          <Icon
            :name="target.icon"
            :size="26"
          />
          <span class="max-w-full truncate px-1">{{ target.label }}</span>
        </button>
        <RouterLink
          v-else
          :to="target.to"
          class="relative flex h-17 w-full flex-col items-center justify-center gap-1 text-[0.875rem]"
          :class="active === target.id && 'bottom-nav-active text-gold-light'"
          :aria-current="active === target.id ? 'page' : undefined"
        >
          <WingSeal
            v-if="sealFirst && index === 0"
            :size="28"
            :tone="active === target.id ? 'active' : 'light'"
          />
          <Icon
            v-else
            :name="target.icon"
            :size="26"
          />
          <span class="max-w-full truncate px-1">{{ target.label }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
