<script setup lang="ts">
/**
 * Tile of the grid view of lists: domain icon or image, title (link with `to`), description. Slots:
 * `media` (a picture in place of `image`/`icon`, e.g. an uploaded one), `badges`, default (facts), `actions`.
 */
import type { RouteLocationRaw } from "vue-router";

import Icon from "@/components/base/Icon.vue";
import type { IconName } from "@/components/base/iconNames";

defineProps<{ title: string; description?: string; icon?: IconName; image?: string; to?: RouteLocationRaw }>();
defineSlots<{ default?(): unknown; media?(): unknown; badges?(): unknown; actions?(): unknown }>();
</script>

<template>
  <article class="card flex flex-col gap-3 p-4">
    <div class="flex items-start gap-3">
      <slot
        v-if="$slots.media"
        name="media"
      />
      <img
        v-else-if="image"
        :src="image"
        alt=""
        class="size-14 shrink-0 rounded-full border border-gold/60 object-cover"
      >
      <Icon
        v-else-if="icon"
        :name="icon"
        :size="36"
        class="shrink-0 text-earth"
      />
      <div class="min-w-0 flex-1">
        <RouterLink
          v-if="to"
          :to="to"
          class="name-link text-[1.125rem] leading-tight hover:underline"
        >
          {{ title }}
        </RouterLink>
        <p
          v-else
          class="name-link text-[1.125rem] leading-tight"
        >
          {{ title }}
        </p>
        <p
          v-if="description"
          class="mt-0.5 text-[0.875rem] leading-snug text-ink-2"
        >
          {{ description }}
        </p>
      </div>
      <slot name="actions" />
    </div>
    <div
      v-if="$slots.badges"
      class="flex flex-wrap gap-1.5"
    >
      <slot name="badges" />
    </div>
    <div
      v-if="$slots.default"
      class="mt-auto border-t border-line pt-3 text-[0.875rem]"
    >
      <slot />
    </div>
  </article>
</template>
