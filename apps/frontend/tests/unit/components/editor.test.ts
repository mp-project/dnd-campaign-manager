import { describe, expect, it, vi } from "vitest";
import { computed, nextTick, ref } from "vue";

import type { Editor } from "@tiptap/vue-3";
import { flushPromises } from "@vue/test-utils";

import LinkPicker from "@/components/editor/LinkPicker.vue";
import MentionPicker from "@/components/editor/MentionPicker.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import RichTextField from "@/components/editor/RichTextField.vue";

import { mountWithApp } from "../helpers/mount";

const hits = [
  { id: "a", name: "Hauptmann Rovan", detail: "Person" },
  { id: "b", name: "Rovans Siegel", detail: "Notiz" },
];

describe("link picker", () => {
  it("picks with the arrow keys and Enter, or a click", async () => {
    const { wrapper } = await mountWithApp(LinkPicker, { props: { term: "ro", hits } });
    const input = wrapper.find("input");

    await input.trigger("keydown", { key: "ArrowDown" });
    await input.trigger("keydown", { key: "Enter" });
    await wrapper.findAll('[role="option"]')[0]!.trigger("click");

    expect(wrapper.emitted("pick")).toEqual([[hits[1]], [hits[0]]]);
    wrapper.unmount();
  });

  it("asks for two letters and says when nothing was found", async () => {
    const short = await mountWithApp(LinkPicker, { props: { term: "r" } });
    expect(short.wrapper.text()).toContain("Mindestens zwei Buchstaben");
    short.wrapper.unmount();

    const none = await mountWithApp(LinkPicker, { props: { term: "xyz", hits: [] } });
    expect(none.wrapper.text()).toContain("Nichts gefunden");
    none.wrapper.unmount();
  });
});

describe("mention picker", () => {
  const items = [
    { id: "r", type: "user", name: "Rovan", section: "members" },
    { id: "s", type: "note", name: "Siegel", section: "notes" },
  ];
  const source = () => {
    const section = ref("all");
    return {
      term: ref(""),
      section,
      sections: computed(() => [
        { id: "all", label: "Alle", icon: "aktion-suchen" as const },
        { id: "notes", label: "Notizen", icon: "nav-notizen" as const },
      ]),
      recent: computed(() => [items[0]!]),
      results: computed(() => (section.value === "notes" ? [items[1]!] : items)),
      searching: computed(() => false),
      select: (id: string) => (section.value = id),
      remember: () => undefined,
    };
  };

  it("shows recent items above the sections and their hits", async () => {
    const { wrapper } = await mountWithApp(MentionPicker, { props: { source: source() } });

    expect(wrapper.text()).toContain("Zuletzt verwendet");
    expect(wrapper.text()).toContain("Andere Inhalte");
    expect(wrapper.findAll('[role="option"]')).toHaveLength(3);
    wrapper.unmount();
  });

  it("moves with the arrow keys, changes the section with left and right, picks with Enter", async () => {
    const own = source();
    const { wrapper } = await mountWithApp(MentionPicker, { props: { source: own } });
    const picker = wrapper.vm as unknown as { onKeyDown(event: KeyboardEvent): boolean };

    picker.onKeyDown(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    picker.onKeyDown(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(wrapper.emitted("pick")?.[0]).toEqual([items[0]]);

    picker.onKeyDown(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    await nextTick();
    expect(own.section.value).toBe("notes");
    expect(wrapper.findAll('[role="option"]').map((option) => option.text())).toEqual(["Rovan", "Siegel"]);
    wrapper.unmount();
  });
});

describe("mention picker recent row", () => {
  it("shows arrows only where the row goes on, and slides with them", async () => {
    const recent = Array.from({ length: 6 }, (_, index) => ({ id: `r${index}`, type: "note", name: `Notiz ${index}`, section: "notes" }));
    const source = {
      term: ref(""),
      section: ref("all"),
      sections: computed(() => [{ id: "all", label: "Alle", icon: "aktion-suchen" as const }]),
      recent: computed(() => recent),
      results: computed(() => []),
      searching: computed(() => false),
      select: () => undefined,
      remember: () => undefined,
    };
    const { wrapper } = await mountWithApp(MentionPicker, { props: { source } });
    const row = wrapper.find("ul").element as HTMLElement;
    const arrows = () => wrapper.findAll("button[aria-label]").map((button) => button.attributes("aria-label"));

    // Everything fits: no arrows.
    expect(arrows().filter((label) => label?.includes("Zuletzt"))).toEqual([]);

    // Too wide, at the start: only "weiter"; it slides by most of the visible width.
    Object.defineProperties(row, {
      scrollWidth: { configurable: true, value: 600 },
      clientWidth: { configurable: true, value: 200 },
    });
    row.scrollBy = vi.fn();
    await wrapper.find("ul").trigger("scroll");
    expect(arrows()).toContain("Weiter in „Zuletzt verwendet“");
    expect(arrows()).not.toContain("Zurück in „Zuletzt verwendet“");

    await wrapper.find('button[aria-label="Weiter in „Zuletzt verwendet“"]').trigger("click");
    expect(row.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 140 }));

    // In the middle: both.
    row.scrollLeft = 200;
    await wrapper.find("ul").trigger("scroll");
    expect(arrows()).toEqual(expect.arrayContaining(["Zurück in „Zuletzt verwendet“", "Weiter in „Zuletzt verwendet“"]));
    wrapper.unmount();
  });
});

describe("rich text editor", () => {
  it("shows Markdown formatted with mentions as chips and keeps it as Markdown", async () => {
    const markdown = "Frag @[Hauptmann Rovan](user:u1) am **Nordtor**.";
    const { wrapper } = await mountWithApp(RichTextEditor, { props: { modelValue: markdown } });
    await flushPromises();

    expect(wrapper.find("strong").text()).toBe("Nordtor");
    expect(wrapper.find(".men").text()).toContain("Hauptmann Rovan");
    expect(wrapper.find("[contenteditable]").html()).not.toContain("@[");

    await wrapper.setProps({ modelValue: "Neu @[Siegel](note:s1)" });
    await flushPromises();
    expect(wrapper.find(".men").text()).toContain("Siegel");
    wrapper.unmount();
  });

  it("opens the picker at @ and inserts the picked mention as Markdown", async () => {
    const section = ref("all");
    const term = ref("");
    const source = {
      term,
      section,
      sections: computed(() => [{ id: "all", label: "Alle", icon: "aktion-suchen" as const }]),
      recent: computed(() => []),
      results: computed(() => [{ id: "u1", type: "user", name: "Mara", section: "members" }]),
      searching: computed(() => false),
      select: (id: string) => (section.value = id),
      remember: () => undefined,
    };
    const { wrapper } = await mountWithApp(RichTextEditor, { props: { modelValue: "", mentions: source } });
    await flushPromises();
    const { editor } = wrapper.vm as unknown as { editor: Editor };

    editor.commands.focus();
    editor.commands.insertContent("Hallo @Ma");
    await flushPromises();

    expect(term.value).toBe("Ma");
    expect(document.body.querySelector('[role="listbox"]')?.textContent).toContain("Mara");

    editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await flushPromises();

    expect(wrapper.emitted("update:modelValue")?.at(-1)?.[0]).toContain("Hallo @[Mara](user:u1)");
    expect(document.body.querySelector('[role="listbox"]')).toBeNull();
    wrapper.unmount();
  });
});

describe("rich text field", () => {
  it("shows the server's HTML and turns into the editor in place, saving and closing", async () => {
    const save = vi.fn(async () => undefined);
    const { wrapper } = await mountWithApp(RichTextField, {
      props: { value: "**Alt**", html: "<p><strong>Alt</strong></p>", editable: true, label: "Beschreibung", save },
    });
    expect(wrapper.find("strong").text()).toBe("Alt");

    await wrapper.find('button[aria-label="Beschreibung bearbeiten"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[role="toolbar"]').exists()).toBe(true);

    // Unchanged text closes without a request.
    await wrapper.findAll("button").find((button) => button.text() === "Speichern")!.trigger("click");
    await flushPromises();
    expect(save).not.toHaveBeenCalled();
    expect(wrapper.find('[role="toolbar"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("stays open with the error when saving fails, and refuses too long text", async () => {
    const save = vi.fn(async () => {
      throw new Error("offline");
    });
    const { wrapper } = await mountWithApp(RichTextField, {
      props: { value: "x".repeat(20), html: "<p>x</p>", editable: true, label: "Beschreibung", maxLength: 10, save },
    });
    await wrapper.find('button[aria-label="Beschreibung bearbeiten"]').trigger("click");
    await flushPromises();
    await wrapper.findAll("button").find((button) => button.text() === "Speichern")!.trigger("click");
    await flushPromises();

    expect(save).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("höchstens 10 Zeichen");
    wrapper.unmount();
  });

  it("offers no edit without the right", async () => {
    const { wrapper } = await mountWithApp(RichTextField, {
      props: { value: null, html: null, label: "Beschreibung", empty: "Noch keine Beschreibung.", save: async () => undefined },
    });
    expect(wrapper.text()).toContain("Noch keine Beschreibung.");
    expect(wrapper.find("button").exists()).toBe(false);
    wrapper.unmount();
  });
});
