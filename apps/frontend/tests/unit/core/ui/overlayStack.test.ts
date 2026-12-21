import type { Editor } from "@tiptap/vue-3";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { computed, defineComponent, h, nextTick, ref } from "vue";

import ModalDialog from "@/components/content/ModalDialog.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import { openOverlayCount } from "@/core/ui/overlayStack";

import { mountWithApp, testRouter } from "../../helpers/mount";

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.body.querySelector<T>(selector);
const escape = (target: EventTarget = document) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const tab = (shiftKey = false) =>
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }));

beforeEach(() => {
  const host = document.createElement("div");
  host.id = "overlay-host";
  document.body.append(host);
});

afterEach(() => {
  document.body.innerHTML = "";
});

function dialog(open: { value: boolean }, props: Record<string, unknown> = {}, content = "Sicher?") {
  return h(
    ModalDialog,
    { title: "Bestätigen", modelValue: open.value, "onUpdate:modelValue": (value: boolean) => (open.value = value), ...props },
    { default: () => content, footer: () => [h("button", { type: "button", id: "first" }, "Abbrechen"), h("button", { type: "button", id: "last" }, "OK")] },
  );
}

/** An editor drawer at its own route; closing it goes to the list. */
async function drawerPage(children: () => unknown) {
  const router = testRouter();
  await router.push("/notizen/neu");
  const result = await mountWithApp(
    defineComponent({
      setup: () => () => h(EditorDrawer, { title: "Notiz", sections: [{ id: "text", label: "Text" }], closeTo: "/notizen" }, { default: children }),
    }),
    { router },
  );
  await flushPromises();
  return { ...result, router };
}

describe("overlay stack", () => {
  it("closes only the top overlay on Escape: a dialog over a drawer, then the drawer", async () => {
    const open = ref(false);
    const { router } = await drawerPage(() => dialog(open));
    open.value = true;
    await flushPromises();
    expect(openOverlayCount()).toBe(2);

    escape();
    await flushPromises();
    expect(open.value).toBe(false);
    expect(router.currentRoute.value.path).toBe("/notizen/neu");

    escape();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/notizen");
  });

  it("closes a drawer on a click beside it, not on a click inside, in a popup over it or dragged out of it", async () => {
    const { router } = await drawerPage(() => h("input", { id: "text" }));
    const press = (down: Element, up: Element = down) => {
      down.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      up.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    };
    const inside = $("#text")!;
    const popup = document.createElement("div");
    document.body.append(popup);

    press(inside);
    press(popup);
    press(inside, $("[data-overlay-backdrop]")!);
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/notizen/neu");

    // The shell around the drawer: what a click on the inert sidebar or top bar reaches.
    press($("#overlay-host")!.parentElement!);
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/notizen");
  });

  it("leaves the overlays alone when something inside used the Escape already", async () => {
    const open = ref(true);
    await mountWithApp(defineComponent({ setup: () => () => dialog(open) }));
    await nextTick();
    const used = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    used.preventDefault();
    document.dispatchEvent(used);
    expect(open.value).toBe(true);
  });

  it("keeps a busy dialog open: Escape, backdrop and close button do nothing", async () => {
    const open = ref(true);
    await mountWithApp(defineComponent({ setup: () => () => dialog(open, { busy: true }) }));
    await nextTick();

    escape();
    $("[role=dialog]")!.parentElement!.click();
    $<HTMLButtonElement>("[role=dialog] button[aria-label]")!.click();
    expect(open.value).toBe(true);
    expect($("[role=dialog]")!.getAttribute("aria-busy")).toBe("true");
  });

  it("makes the page behind a modal inert and gives it back when it closes", async () => {
    const open = ref(true);
    const { wrapper } = await mountWithApp(defineComponent({ setup: () => () => h("div", [h("button", "Seite"), dialog(open)]) }));
    await flushPromises();
    const page = wrapper.element as HTMLElement;
    expect(page.closest("[inert]")).not.toBeNull();
    expect($("[role=dialog]")!.closest("[inert]")).toBeNull();

    open.value = false;
    await flushPromises();
    expect(page.closest("[inert]")).toBeNull();
    expect(document.querySelectorAll("[inert]")).toHaveLength(0);
  });

  it("leaves hosts marked to stay usable (the toasts) out of the inert page", async () => {
    const open = ref(true);
    const toasts = document.createElement("div");
    toasts.setAttribute("data-overlay-keep", "");
    document.body.append(toasts);
    await mountWithApp(defineComponent({ setup: () => () => h("div", [h("button", "Seite"), dialog(open)]) }));
    await flushPromises();
    expect(document.querySelectorAll("[inert]").length).toBeGreaterThan(0);
    expect(toasts.hasAttribute("inert")).toBe(false);

    open.value = false;
    await flushPromises();
    toasts.remove();
  });

  it("keeps Tab inside the top modal, both ways round", async () => {
    const open = ref(true);
    await mountWithApp(defineComponent({ setup: () => () => dialog(open) }));
    await flushPromises();
    $<HTMLButtonElement>("#last")!.focus();
    tab();
    // The close button in the head comes first.
    expect(document.activeElement).toBe($("[role=dialog] button[aria-label]"));
    tab(true);
    expect(document.activeElement).toBe($("#last"));
  });

  it("closes the mention suggestions on Escape, not the drawer with the text", async () => {
    const section = ref("all");
    const source = {
      term: ref(""),
      section,
      sections: computed(() => [{ id: "all", label: "Alle", icon: "aktion-suchen" as const }]),
      recent: computed(() => []),
      results: computed(() => [{ id: "u1", type: "user", name: "Mara", section: "members" }]),
      searching: computed(() => false),
      select: (id: string) => (section.value = id),
      open: () => undefined,
      remember: () => undefined,
    };
    const text = ref<InstanceType<typeof RichTextEditor>>();
    const { router } = await drawerPage(() => h(RichTextEditor, { ref: text, modelValue: "", mentions: source }));
    const { editor } = text.value as unknown as { editor: Editor };
    editor.commands.focus();
    editor.commands.insertContent("Lange Notiz … @Ma");
    await flushPromises();
    expect($('[role="listbox"]')?.textContent).toContain("Mara");

    escape(editor.view.dom);
    await flushPromises();
    expect($('[role="listbox"]')).toBeNull();
    expect(router.currentRoute.value.path).toBe("/notizen/neu");
    expect(editor.getText()).toContain("Lange Notiz");
  });
});
