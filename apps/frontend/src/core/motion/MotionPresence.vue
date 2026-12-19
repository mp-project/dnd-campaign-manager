<script setup lang="ts">
/**
 * Something appearing and disappearing (`v-if`/`v-show` on its one child): the app's replacement for
 * `<Transition name="…">`. The component names the `effect`; how it moves is decided centrally
 * (`effects/config.ts`). An effect finds its pieces by `data-motion` (`panel`, `backdrop`, `body`,
 * `sections`). Closing in the middle of opening turns the movement around, and opening again while it
 * still closes goes on from there.
 * - `appear`: also when it is there from the start; `flow` only in the flow style.
 * - `origin`: what it comes out of (a menu's trigger). Dialogs take the last click by themselves.
 * - `farewell`: it also moves out when the whole component goes with its route. Vue removes such an
 *   element at once, so it is put back for that moment, inert and hidden from screen readers.
 * - `exchange`: asked when it goes with its route: whether another one takes its place in the same
 *   moment, and how. Then it gives way above the new one instead of moving out.
 */
import { computed, getCurrentInstance, onBeforeUnmount, onUnmounted } from "vue";

import { useFlow } from "./effects";
import { PLAIN_CLASS, type PresenceEffect } from "./effects/plain";
import type { WindowExchange } from "@/core/ui/contentWindow";

const props = defineProps<{
  effect: PresenceEffect;
  appear?: boolean | "flow";
  origin?: HTMLElement | null;
  farewell?: boolean;
  exchange?: () => WindowExchange | null;
}>();
defineSlots<{ default(): unknown }>();

const instance = getCurrentInstance()!;
const flow = useFlow(() => props.effect);
let previous: HTMLElement | null = null;

const transition = computed(() => {
  const engine = flow.value;
  if (!engine) {
    const name = PLAIN_CLASS[props.effect];
    return name ? { name, appear: props.appear === true } : { css: false };
  }
  return {
    css: false,
    appear: !!props.appear,
    onEnter: (element: Element, done: () => void) => {
      const context = { origin: props.origin, previous };
      previous = element as HTMLElement;
      engine.enter(props.effect, element as HTMLElement, context, done);
    },
    onLeave: (element: Element, done: () => void) => {
      previous = element as HTMLElement;
      engine.leave(props.effect, element as HTMLElement, { origin: props.origin }, done);
    },
  };
});

let goodbye: (() => void) | null = null;
onBeforeUnmount(() => {
  const engine = flow.value;
  const element: unknown = instance.subTree.el;
  if (!props.farewell || !engine || !(element instanceof HTMLElement)) return;
  const parent = element.parentElement;
  const next = element.nextSibling;
  const scrolled = [element, ...element.querySelectorAll<HTMLElement>("[class*=overflow]")]
    .filter((box) => box.scrollTop > 0)
    .map((box) => ({ box, top: box.scrollTop }));
  goodbye = () => {
    if (!parent?.isConnected || element.isConnected) return;
    element.inert = true;
    element.setAttribute("aria-hidden", "true");
    parent.insertBefore(element, next?.parentNode === parent ? next : null);
    for (const { box, top } of scrolled) box.scrollTop = top;
    const exchange = props.exchange?.();
    if (exchange) engine.giveWay(element, exchange, () => element.remove());
    else engine.leave(props.effect, element, {}, () => element.remove());
  };
});
onUnmounted(() => goodbye?.());
</script>

<template>
  <Transition v-bind="transition">
    <slot />
  </Transition>
</template>
