import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import { useScrollToTopOnNewPage } from "@/core/ui/pageScroll";

const Empty = { render: () => null };

describe("scrolling the work surface on navigation", () => {
  it("starts a new page at the top, but keeps the page still while a drawer opens and closes", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/list", component: Empty, children: [{ path: "neu", component: Empty }] },
        { path: "/other", component: Empty },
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
    await flushPromises();
    expect(scrollTo).not.toHaveBeenCalled();

    await router.push("/other");
    await flushPromises();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
