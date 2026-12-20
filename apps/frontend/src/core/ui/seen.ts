import { onBeforeUnmount, type Ref, ref, watch } from "vue";

/**
 * Whether an element was scrolled into view, for parts that load only then; starts over when
 * `key` changes. Where the browser can't tell, it counts as seen.
 */
export function useSeen(element: Ref<HTMLElement | undefined>, key: () => unknown): Readonly<Ref<boolean>> {
  const seen = ref(false);
  let observer: IntersectionObserver | undefined;
  const stop = () => observer?.disconnect();

  watch(
    [element, key],
    ([target]) => {
      stop();
      seen.value = typeof IntersectionObserver === "undefined";
      if (!target || seen.value) return;
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.value = true;
        stop();
      });
      observer.observe(target);
    },
    { immediate: true, flush: "post" },
  );
  onBeforeUnmount(stop);

  return seen;
}
