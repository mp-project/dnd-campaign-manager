import { onBeforeUnmount, ref, type Ref, watch } from "vue";

/**
 * Height of the visual viewport (the part above the on-screen keyboard) while `active` is true, else
 * null. Own listener on purpose: iOS Safari ignores `interactive-widget=resizes-content`, so `dvh`
 * still counts the area under the keyboard there; only `visualViewport` knows it.
 */
export function useVisualViewportHeight(active: () => boolean): Ref<number | null> {
  const height = ref<number | null>(null);
  const viewport = typeof window === "undefined" ? undefined : window.visualViewport;

  function update(): void {
    height.value = viewport ? Math.round(viewport.height) : null;
  }

  function stop(): void {
    viewport?.removeEventListener("resize", update);
    height.value = null;
  }

  watch(
    active,
    (on) => {
      if (!viewport) return;
      if (on) {
        update();
        viewport.addEventListener("resize", update);
      } else stop();
    },
    { immediate: true },
  );
  onBeforeUnmount(stop);
  return height;
}
