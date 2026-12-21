import { type Ref, watch } from "vue";
import { useRoute } from "vue-router";

import { publicPageOf } from "@/core/seo/publicPages";

import { flowFor } from "./effects";

/**
 * A new page of the shell comes in. Tabs, dialogs and editors are child routes of the same page, or
 * routes of their own naming the same `page` (the character sheet's tabs), and bring their own movement. `container` is the parchment sheet the page lies on.
 */
export function usePageMotion(container: () => HTMLElement | null | undefined): void {
  const route = useRoute();
  watch(
    () => [route.meta.page ?? route.matched[1]?.components?.default, route.params.campaign],
    ([page, campaign], [pageBefore, campaignBefore]) => {
      const element = container();
      if (!element || !page || (page === pageBefore && campaign === campaignBefore)) return;
      flowFor("page")?.page(element, { still: !!route.meta.fullBleed });
    },
    { flush: "post" },
  );
}

/** The change between two public pages that are listed for it (`PUBLIC_PAGES`). */
export function usePublicPageMotion(container: Readonly<Ref<HTMLElement | undefined>>): void {
  const route = useRoute();
  watch(
    () => publicPageOf(route),
    (page, before) => {
      if (container.value && page?.pageTransition && before?.pageTransition) flowFor("publicPage")?.publicPage(container.value);
    },
    { flush: "post" },
  );
}
