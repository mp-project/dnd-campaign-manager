import { describe, expect, it } from "vitest";
import { reactive } from "vue";

import NoteFields from "@/modules/notes/components/NoteFields.vue";
import type { NoteForm } from "@/modules/notes/noteEditing";

import { mountWithApp } from "../../helpers/mount";

const form = (overrides: Partial<NoteForm> = {}): NoteForm =>
  reactive({
    name: "Rovans Siegel",
    category: "NOTE",
    status: "ACTIVE",
    summary: "",
    content: "",
    visibility: "PRIVATE",
    visibleTo: [],
    pinned: false,
    gmNotes: "",
    ...overrides,
  });

const errors = { name: "", summary: "", visibleTo: "" };
const players = [
  { userId: "u-1", displayName: "Jonas" },
  { userId: "u-2", displayName: "Jana" },
];

async function mountFields(props: { form: NoteForm; isAuthor?: boolean; canShare?: boolean; withGmNotes?: boolean }) {
  const { wrapper } = await mountWithApp(NoteFields, {
    props: {
      form: props.form,
      errors,
      part: "all",
      players,
      isAuthor: props.isAuthor ?? true,
      canShare: props.canShare ?? true,
      withGmNotes: props.withGmNotes ?? false,
      campaignId: null,
    },
  });
  return wrapper;
}

const radio = (wrapper: Awaited<ReturnType<typeof mountFields>>, value: string) =>
  wrapper.find(`input[type="radio"][value="${value}"]`);

describe("note fields", () => {
  it("lets players share only while the game master allows it", async () => {
    const wrapper = await mountFields({ form: form(), canShare: false });

    expect(radio(wrapper, "ALL").attributes("disabled")).toBeDefined();
    expect(radio(wrapper, "SELECTED").attributes("disabled")).toBeDefined();
    expect(radio(wrapper, "GM_ONLY").attributes("disabled")).toBeUndefined();
    expect(wrapper.text()).toContain("erlaubt gerade nicht");
    wrapper.unmount();
  });

  it("keeps a shared visibility selectable after the right was taken away", async () => {
    const wrapper = await mountFields({ form: form({ visibility: "ALL" }), canShare: false });

    expect(radio(wrapper, "ALL").attributes("disabled")).toBeUndefined();
    expect(radio(wrapper, "SELECTED").attributes("disabled")).toBeDefined();
    wrapper.unmount();
  });

  it("names readers for selected players and leaves the audience to the author", async () => {
    const note = form({ visibility: "SELECTED" });
    const wrapper = await mountFields({ form: note });

    await wrapper.findAll('input[type="checkbox"], [role="checkbox"]').at(0)?.trigger("click");
    expect(wrapper.text()).toContain("Jonas");
    wrapper.unmount();

    const notMine = await mountFields({ form: form({ visibility: "GM_ONLY" }), isAuthor: false });

    for (const value of ["PRIVATE", "GM_ONLY", "SELECTED", "ALL"]) {
      expect(radio(notMine, value).attributes("disabled")).toBeDefined();
    }
    expect(notMine.text()).toContain("Nur der Autor");
    notMine.unmount();
  });

  it("writes the text in the rich text editor", async () => {
    const wrapper = await mountFields({ form: form({ content: "Frag **Rovan**." }) });

    expect(wrapper.find('[role="toolbar"]').exists()).toBe(true);
    expect(wrapper.find("strong").text()).toBe("Rovan");
    wrapper.unmount();
  });

  it("shows the GM notes only to game master and editors", async () => {
    const player = await mountFields({ form: form() });
    expect(player.text()).not.toContain("SL-Notizen");
    player.unmount();

    const gm = await mountFields({ form: form(), withGmNotes: true });
    expect(gm.text()).toContain("SL-Notizen");
    gm.unmount();
  });
});
