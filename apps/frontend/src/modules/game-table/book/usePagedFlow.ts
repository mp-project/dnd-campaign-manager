import { onBeforeUnmount, onMounted, type Ref, ref } from "vue";

import { pagesPerSpread, spreadCount, spreadOf } from "./pages";

/**
 * Spreads the content of `flow` over pages as high as its box: CSS columns, one per page, of which
 * `viewport` shows one or two; turning moves the flow by a spread, so everything on the pages stays
 * usable. Elements marked `data-book-break` may start the right page: the last of them for which what
 * stands before it still fits on the left one. Measured anew when the box, the content or a picture changes, which no
 * CSS tells (hence the observers), once per frame.
 */
export function usePagedFlow(viewport: Ref<HTMLElement | undefined>, flow: Ref<HTMLElement | undefined>, end: Ref<HTMLElement | undefined>) {
  const perSpread = ref<1 | 2>(2);
  const spread = ref(0);
  const pages = ref(1);
  const spreads = ref(1);
  let step = 1;
  let frame = 0;

  const pageOf = (element: Element): number => {
    const left = element.getBoundingClientRect().left - flow.value!.getBoundingClientRect().left;
    return Math.max(0, Math.floor((left + 2) / step));
  };

  function show(next: number): void {
    spread.value = Math.min(Math.max(next, 0), spreads.value - 1);
    if (flow.value) flow.value.style.transform = `translateX(${-spread.value * perSpread.value * step}px)`;
  }

  function measure(): void {
    const [box, element] = [viewport.value, flow.value];
    if (!box || !element || !end.value || !box.clientWidth) return;
    perSpread.value = pagesPerSpread(box.clientWidth);
    step = box.clientWidth / perSpread.value;
    const margin = element.offsetLeft;
    element.style.columnWidth = `${step - 2 * margin}px`;
    element.style.columnGap = `${2 * margin}px`;
    const breaks = [...element.querySelectorAll<HTMLElement>("[data-book-break]")];
    for (const entry of breaks) Object.assign(entry.style, { breakBefore: "", marginTop: "" });
    const second = perSpread.value === 2 ? breaks.filter((entry) => pageOf(entry) === 0).at(-1) : undefined;
    if (second) Object.assign(second.style, { breakBefore: "column", marginTop: "0" });
    pages.value = pageOf(end.value) + 1;
    spreads.value = spreadCount(pages.value, perSpread.value);
    show(spread.value);
  }

  const later = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  };
  const resized = new ResizeObserver(later);
  const changed = new MutationObserver(later);
  onMounted(() => {
    measure();
    resized.observe(viewport.value!);
    changed.observe(flow.value!, { childList: true, subtree: true, characterData: true, attributeFilter: ["open", "aria-expanded"] });
    flow.value!.addEventListener("load", later, true);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    changed.disconnect();
  });

  return { perSpread, spread, pages, spreads, show, measure, spreadOfElement: (element: Element) => spreadOf(pageOf(element), perSpread.value) };
}
