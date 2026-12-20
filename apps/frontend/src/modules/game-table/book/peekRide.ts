import { type Ref, ref, watch } from "vue";

import { contentPeekPlace, contentPeeks } from "@/core/content/contentPeek";

/**
 * How far an element at the book's right side rides to the left so that it stands at the edge of the
 * window content slides into; 0 while none is open. `beyond`: how far it reaches past the book's right edge
 * (negative: ends before it). Goes with the class `peek-window-rider`.
 */
export function usePeekRide(element: Ref<HTMLElement | null>, beyond: number, changes: () => unknown[]): Ref<number> {
  const ride = ref(0);
  watch(
    () => [contentPeeks.some((entry) => entry.beside), contentPeekPlace.value, ...changes()] as const,
    ([isOpen, place]) => {
      const book = element.value?.offsetParent?.getBoundingClientRect();
      ride.value = isOpen && place && book ? Math.min(0, (place as HTMLElement).getBoundingClientRect().left - (book.right + beyond)) : 0;
    },
    { flush: "post" },
  );
  return ride;
}
