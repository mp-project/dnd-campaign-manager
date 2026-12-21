import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";

import PagedSlider from "@/components/page/PagedSlider.vue";

import { mountWithApp } from "../helpers/mount";

async function open(count: number) {
  const { wrapper } = await mountWithApp(PagedSlider as never, {
    props: { items: Array.from({ length: count }, (_, index) => `n${index + 1}`), itemKey: (item: string) => item, label: "Bereiche", rows: 2, columns: 3 },
    slots: { default: ({ item }: { item: string }) => h("span", item) },
  } as never);
  return wrapper;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("PagedSlider", () => {
  it("is a plain grid while everything fits on one page", async () => {
    const wrapper = await open(6);
    expect(wrapper.findAll("ul")).toHaveLength(1);
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("spreads more over pages, turned by the arrows and the dots", async () => {
    const wrapper = await open(14);
    expect(wrapper.findAll("ul").map((page) => page.findAll("li").length)).toEqual([6, 6, 2]);

    const [previous, ...rest] = wrapper.findAll("button");
    const next = rest.at(-1)!;
    expect(previous!.attributes("disabled")).toBeDefined();
    await next.trigger("click");
    expect(wrapper.find("[aria-current]").attributes("aria-label")).toBe("Seite 2 von 3");
    await rest[2]!.trigger("click");
    expect(next.attributes("disabled")).toBeDefined();
  });

  it("counts instead of showing a dot per page from seven pages on", async () => {
    expect((await open(60)).text()).toContain("1 / 10");
  });
});
