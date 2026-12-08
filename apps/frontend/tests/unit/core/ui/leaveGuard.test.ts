import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h, ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";

import EditorDrawer from "@/components/editor/EditorDrawer.vue";

import { mountWithApp } from "../../helpers/mount";

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.body.querySelector<T>(selector);
const button = (label: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim() === label);
const escape = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));

beforeEach(() => {
  const host = document.createElement("div");
  host.id = "overlay-host";
  document.body.append(host);
});

afterEach(() => {
  document.body.replaceChildren();
});

/** The drawer as the route component of `/notizen/neu`, like an editor child route in the app. */
async function drawer(unsaved: { value: boolean }) {
  const Page = defineComponent({
    setup: () => () =>
      h(EditorDrawer, { title: "Notiz", sections: [{ id: "text", label: "Text" }], closeTo: "/notizen", unsaved: unsaved.value }, () => "…"),
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/notizen", component: { render: () => null } },
      { path: "/notizen/neu", component: Page },
    ],
  });
  await router.push("/notizen/neu");
  await mountWithApp(defineComponent({ setup: () => () => h(RouterView) }), { router });
  await flushPromises();
  return router;
}

const asking = () => [...document.body.querySelectorAll("[role=dialog]")].some((dialog) => dialog.getAttribute("aria-label") === "Änderungen verwerfen?");

describe("leaving with unsaved input", () => {
  it("closes at once without changes", async () => {
    const router = await drawer(ref(false));
    escape();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/notizen");
  });

  it("asks first; Escape and 'keep editing' stay, 'discard' closes", async () => {
    const router = await drawer(ref(true));

    escape();
    await flushPromises();
    expect(asking()).toBe(true);
    expect(router.currentRoute.value.path).toBe("/notizen/neu");

    // Escape now closes the question only (top overlay), the drawer stays.
    escape();
    await flushPromises();
    expect(asking()).toBe(false);
    expect(router.currentRoute.value.path).toBe("/notizen/neu");

    $<HTMLButtonElement>("[role=dialog] button[aria-label='Editor schließen']")!.click();
    await flushPromises();
    button("Weiter bearbeiten")!.click();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/notizen/neu");

    button("Verwerfen")!.click(); // the drawer's own discard button
    await flushPromises();
    expect(asking()).toBe(true);
    [...document.body.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((entry) => entry.textContent?.trim() === "Verwerfen" && entry.closest("[aria-label='Änderungen verwerfen?']"))!.click();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/notizen");
  });
});
