<script setup lang="ts">
/**
 * A screenshot of the app in the page's language in the golden frame of the work surface. With a demo the picture
 * leads to that screen of the demo in a new tab and says so when pointed at or focused. Loaded lazily.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import { useAppI18n } from "@/core/i18n";

import { demoScreenUrl } from "@/core/demo";
import { SCREEN_HEIGHT, SCREEN_WIDTH, type Screen, screenSource } from "../screens";

const props = defineProps<{ screen: Screen }>();
const { t, locale } = useAppI18n();
const href = demoScreenUrl(props.screen.demoPath);
const source = computed(() => screenSource(props.screen, locale.value));
</script>

<template>
  <component
    :is="href ? 'a' : 'div'"
    :data-track="href ? 'landing.screen' : undefined"
    :data-track-detail="href ? screen.demoPath : undefined"
    :href="href ?? undefined"
    :target="href ? '_blank' : undefined"
    :rel="href ? 'noopener' : undefined"
    class="group relative block overflow-hidden rounded-card border border-gold bg-navy-950 shadow-soft"
  >
    <img
      :src="source"
      :alt="t(screen.alt)"
      :width="screen.width ?? SCREEN_WIDTH"
      :height="screen.height ?? SCREEN_HEIGHT"
      loading="lazy"
      decoding="async"
      class="block h-auto w-full"
    >
    <span
      v-if="href"
      class="absolute right-3 bottom-3 inline-flex items-center gap-2 rounded-full border border-gold bg-navy-950 px-3 py-1.5 text-[0.875rem] text-gold-light opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      <Icon
        name="aktion-ansehen"
        :size="16"
      />
      {{ t("landing.screens.open") }}
    </span>
  </component>
</template>
