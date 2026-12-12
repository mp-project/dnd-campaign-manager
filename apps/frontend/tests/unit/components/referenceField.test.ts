import { describe, expect, it } from "vitest";
import { nextTick } from "vue";

import SafeHtml from "@/components/content/SafeHtml.vue";
import ReferenceField from "@/components/editor/ReferenceField.vue";

import { mountWithApp } from "../helpers/mount";

const field = (props: Record<string, unknown>) =>
  mountWithApp(ReferenceField, {
    props: { id: "ref", value: "a1", reference: { name: "Test Folgekapitel" }, icon: "nav-storylines", hits: [], ...props },
    attachTo: document.body,
  });

describe("a reference field's picker", () => {
  it("closes on Escape with an empty search, without the Escape reaching the dialog around it", async () => {
    const { wrapper } = await field({ open: true, "onUpdate:open": (open: boolean) => void wrapper.setProps({ open }) });
    const outside: KeyboardEvent[] = [];
    document.addEventListener("keydown", (event) => outside.push(event));
    await wrapper.find("input").trigger("keydown", { key: "Escape" });
    await nextTick();

    expect(wrapper.emitted("update:open")?.at(-1)).toEqual([false]);
    expect(outside).toHaveLength(0);
    wrapper.unmount();
  });

  it("first empties a typed search, then closes", async () => {
    const { wrapper } = await field({ open: true, term: "Fol" });
    await wrapper.find("input").trigger("keydown", { key: "Escape" });

    expect(wrapper.emitted("update:term")?.at(-1)).toEqual([""]);
    expect(wrapper.emitted("update:open")).toBeUndefined();
    wrapper.unmount();
  });
});

describe("server HTML", () => {
  it("keeps the classes it is given on the text", async () => {
    const { wrapper } = await mountWithApp(SafeHtml, { props: { html: "<p>Nebel</p>" }, attrs: { class: "font-heading italic" } });
    expect(wrapper.find(".safe-html").classes()).toEqual(expect.arrayContaining(["font-heading", "italic"]));
  });
});
