import { type Ref, watch } from "vue";
import { useRoute } from "vue-router";

/**
 * A new page starts at the top of the work surface. Opening or closing a drawer (a child route of
 * the page, such as `…/neu` or `…/einladen`) is no new page: the page behind it stays where it was.
 * Neither is another route with the same component (the tabs of the character sheet).
 */
export function useScrollToTopOnNewPage(scroller: Ref<HTMLElement | undefined>): void {
  const route = useRoute();

  watch(
    () => route.matched,
    (to, from) => {
      const opened = from.length > 0 && to.includes(from.at(-1)!);
      const closed = to.length > 0 && from.includes(to.at(-1)!);
      const component = to.at(-1)?.components?.default;
      const samePage = !!component && component === from.at(-1)?.components?.default;
      if (!opened && !closed && !samePage) scroller.value?.scrollTo(0, 0);
    },
  );
}
