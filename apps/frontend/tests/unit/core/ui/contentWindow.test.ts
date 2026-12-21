import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterLink, RouterView, useRoute, useRouter } from "vue-router";

import ContentWindow from "@/components/content/ContentWindow.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import { useEntryRoute } from "@/core/ui/contentWindow";

import { mountWithApp } from "../../helpers/mount";

type Entry = { id: string; status?: string };
const ENTRIES: Entry[] = [{ id: "a" }, { id: "b" }, { id: "alt", status: "ARCHIVED" }];

const List = defineComponent({
  setup() {
    const route = useRoute();
    const entryRoute = useEntryRoute<Entry>(
      ({ id }) => ({ name: "view", params: { id } }),
      ({ id }) => ({ name: "edit", params: { id } }),
    );
    return () => [
      ...ENTRIES.map((entry) => h(RouterLink, { to: entryRoute(entry), id: `entry-${entry.id}` }, () => entry.id)),
      h("div", { id: "overlay-host" }),
      h(RouterView, { key: route.fullPath }),
    ];
  },
});
const Overview = defineComponent({
  setup() {
    const { params } = useRoute();
    const router = useRouter();
    return () =>
      h(
        ContentWindow,
        {
          modelValue: true,
          title: "Übersicht",
          icon: "nav-orte",
          editTo: { name: "edit", params },
          "onUpdate:modelValue": () => void router.push({ name: "list" }),
        },
        () => "Inhalt",
      );
  },
});
const Editor = defineComponent({
  setup() {
    const { params } = useRoute();
    return () =>
      h(
        EditorDrawer,
        {
          window: true,
          title: "Editor",
          sections: [
            { id: "basics", label: "Grunddaten" },
            { id: "text", label: "Text" },
          ],
          viewTo: { name: "view", params },
          closeTo: { name: "list" },
        },
        { default: ({ section }: { section?: string }) => h("p", { id: "section" }, section) },
      );
  },
});

async function settle() {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
}
async function click(selector: string) {
  document.querySelector<HTMLElement>(selector)!.click();
  await settle();
}

let unmount = () => {};
async function start(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/list",
        name: "list",
        component: List,
        children: [
          { path: ":id/edit", name: "edit", component: Editor },
          { path: ":id", name: "view", component: Overview },
        ],
      },
    ],
  });
  await router.push(path);
  const { wrapper } = await mountWithApp(
    defineComponent({ setup: () => () => h(RouterView) }),
    { router },
  );
  unmount = () => wrapper.unmount();
  await settle();
  return router;
}

afterEach(() => {
  unmount();
  document.body.innerHTML = "";
});

describe("content window", () => {
  it("opens an entry in its overview and keeps the list usable", async () => {
    const router = await start("/list");
    await click("#entry-a");
    expect(router.currentRoute.value.name).toBe("view");
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(document.querySelector('[role="dialog"]')!.hasAttribute("aria-modal")).toBe(false);
  });

  it("stays in the editor and its section for the next entry, but not for an archived one", async () => {
    const router = await start("/list/a/edit");
    await click('[data-track-detail="text"]');
    await click("#entry-b");
    expect(router.currentRoute.value.fullPath).toBe("/list/b/edit");
    expect(document.querySelector("#section")!.textContent).toBe("text");

    await click("#entry-alt");
    expect(router.currentRoute.value.fullPath).toBe("/list/alt");
  });

  it("starts with the overview and the first section again once it was closed", async () => {
    const router = await start("/list/a/edit");
    await click('[data-track-detail="text"]');
    await click('[data-track="editor.close"]');
    expect(router.currentRoute.value.name).toBe("list");
    await click("#entry-b");
    expect(router.currentRoute.value.name).toBe("view");
    await click('[data-track="editor.tab.edit"]');
    expect(document.querySelector("#section")!.textContent).toBe("basics");
  });

  it("discards an editor to the overview", async () => {
    const router = await start("/list/a/edit");
    await click('[data-track="editor.discard"]');
    expect(router.currentRoute.value.fullPath).toBe("/list/a");
  });
});
