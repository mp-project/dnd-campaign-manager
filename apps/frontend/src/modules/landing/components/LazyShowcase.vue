<script setup lang="ts">
/**
 * A heavy landing showcase loaded only when it comes near the screen, its own chunk out of the start
 * page's bundle. Until then a skeleton holds its place in its rendered size (`height`: mobile and
 * from `md`, measured), so nothing jumps. While prerendering it loads at once and holds the page until it is
 * in (`holdPrerender`), so the saved HTML is complete. An IntersectionObserver on purpose: loading
 * code is no animation (GSAP's ScrollTrigger would pull GSAP into the start bundle for it).
 */
import { type Component, markRaw, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";

import Skeleton from "@/components/base/Skeleton.vue";
import { logger } from "@/core/log";
import { holdPrerender, isPrerendering } from "@/core/seo/prerenderHold";

const props = defineProps<{ load: () => Promise<{ default: Component }>; height: { base: string; md: string } }>();

/** Starts loading a little before the showcase scrolls into view. */
const NEAR = "600px 0px";

const host = ref<HTMLElement>();
const component = shallowRef<Component | null>(null);
let started = false;
let observer: IntersectionObserver | undefined;

function start(): void {
  if (started) return;
  started = true;
  observer?.disconnect();
  const loading = props
    .load()
    .then((module) => {
      component.value = markRaw(module.default);
    })
    .catch((error: unknown) => {
      // Fallback: the skeleton stays (a showcase is decoration, the page works without it).
      logger.warn("landing.showcaseLoadFailed", { error });
    });
  holdPrerender(loading);
}

if (isPrerendering()) start();

onMounted(() => {
  if (started) return;
  if (typeof IntersectionObserver === "undefined") {
    start();
    return;
  }
  observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && start(), { rootMargin: NEAR });
  if (host.value) observer.observe(host.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div
    ref="host"
    data-lazy-showcase
  >
    <component
      :is="component"
      v-if="component"
    />
    <Skeleton
      v-else
      shape="block"
      class="lazy-skeleton"
      :style="{ '--lazy-height': height.base, '--lazy-height-md': height.md }"
    />
  </div>
</template>

<style scoped>
.lazy-skeleton {
  height: var(--lazy-height);
}
@media (min-width: 768px) {
  .lazy-skeleton {
    height: var(--lazy-height-md);
  }
}
</style>
