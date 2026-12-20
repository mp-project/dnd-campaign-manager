import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import { useScrollToTopOnNewPage } from "@/core/ui/pageScroll";

const Empty = { render: () => null };
const Other = { render: () => null };

describe("scrolling the work surface on navigation", () => {
  it("starts a new page at the top, but keeps the page still between its tabs and while a drawer opens and closes, also between lazy routes naming one page", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/list", component: Empty, children: [{ path: "neu", component: Empty }] },
        { path: "/list/tab", component: Empty },
        { path: "/other", component: Other },
        { path: "/sheet", component: () => Promise.resolve(Empty), meta: { page: "sheet" } },
        { path: "/sheet/build", component: () => Promise.resolve(Empty), meta: { page: "sheet" } },
      ],
    });
    await router.push("/list");
    const scrollTo = vi.fn();
    mount(
      defineComponent({
        setup() {
          useScrollToTopOnNewPage(ref({ scrollTo } as unknown as HTMLElement));
          return () => h("div");
        },
      }),
      { global: { plugins: [router] } },
    );

    await router.push("/list/neu");
    await router.push("/list");
    await router.push("/list/tab");
    await flushPromises();
    expect(scrollTo).not.toHaveBeenCalled();

    await router.push("/other");
    await flushPromises();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);

    await router.push("/sheet");
    await flushPromises();
    scrollTo.mockClear();
    await router.push("/sheet/build");
    await flushPromises();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
