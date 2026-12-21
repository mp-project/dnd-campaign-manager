<script setup lang="ts">
/**
 * The highlight of the chosen entry as one element of its own that glides from entry to entry. First
 * child of a positioned container; `selector` finds the entry inside, `active` says when it changed.
 * Only there in the flow style: the container then carries `data-glide`, with which the entries drop
 * their own highlight (the plain style keeps it). A `ResizeObserver` follows a layout that changes
 * around it (fonts, groups opening), which no state announces.
 */
import { onBeforeUnmount, ref, watch } from "vue";

import { useFlow } from "./effects";

const props = withDefaults(defineProps<{ active: unknown; selector: string; tag?: string }>(), { tag: "span" });
const marker = ref<HTMLElement>();
const flow = useFlow(() => "marker");
let observer: ResizeObserver | undefined;
let container: HTMLElement | null = null;
let observed: HTMLElement | null = null;

function update(glide: boolean): void {
  if (!marker.value || !container || !flow.value) return;
  const target = container.querySelector<HTMLElement>(props.selector);
  if (target !== observed) {
    if (observed) observer?.unobserve(observed);
    if (target) observer?.observe(target);
    observed = target;
  }
  flow.value.moveMarker(marker.value, container, target, glide);
}

function release(): void {
  observer?.disconnect();
  container?.removeAttribute("data-glide");
  container = null;
  observed = null;
}

watch(
  marker,
  (element) => {
    release();
    container = element?.parentElement ?? null;
    if (!container) return;
    container.setAttribute("data-glide", "");
    observer = new ResizeObserver(() => update(false));
    observer.observe(container);
    update(false);
  },
  { flush: "post" },
);
watch(() => props.active, () => update(true), { flush: "post" });
onBeforeUnmount(release);
</script>

<template>
  <component
    :is="tag"
    v-if="flow"
    ref="marker"
    class="glide-marker"
    role="presentation"
    aria-hidden="true"
  />
</template>
