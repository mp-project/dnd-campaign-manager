import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

import { ApiError } from "@/core/api/errors";
import type { FullNote } from "@/modules/notes/api";
import { useNoteEditing } from "@/modules/notes/noteEditing";

import { mountWithApp } from "../../helpers/mount";

const updateNote = vi.fn();
vi.mock("@/modules/notes/api", async (original) => ({
  ...(await original<typeof import("@/modules/notes/api")>()),
  updateNote: (...args: unknown[]) => updateNote(...args),
}));

const NOTE = {
  view: "FULL",
  id: "n1",
  assetId: "a1",
  authorId: "u1",
  name: "Rovans Siegel",
  category: "CLUE",
  status: "ACTIVE",
  summary: null,
  content: "Ein Siegel aus Bronze.",
  visibility: "GM_ONLY",
  visibleTo: [],
  pinned: false,
  gmNotes: null,
  version: 3,
  assetVersion: 5,
} as unknown as FullNote;

async function setup() {
  const note = ref<FullNote | null>({ ...NOTE });
  let editing!: ReturnType<typeof useNoteEditing>;
  await mountWithApp(
    defineComponent({
      setup() {
        editing = useNoteEditing({
          campaignId: ref("c1"),
          note,
          key: () => "n1",
          defaults: () => ({}),
          withGmNotes: ref(true),
        });
        return () => h("div");
      },
    }),
  );
  return { note, editing };
}

beforeEach(() => updateNote.mockReset());

describe("note editing", () => {
  it("keeps the text being written when somebody else saves the note meanwhile", async () => {
    const { note, editing } = await setup();
    editing.form.content = "Ein Siegel aus Bronze, darunter eine Rune.";

    // A realtime refresh brings Mara's new name; the typed text stays.
    note.value = { ...NOTE, name: "Rovans altes Siegel", version: 4 } as FullNote;
    await nextTick();
    expect(editing.form.name).toBe("Rovans altes Siegel");
    expect(editing.form.content).toBe("Ein Siegel aus Bronze, darunter eine Rune.");
    expect(editing.dirty.value).toBe(true);
    expect(editing.conflict.value).toBe(false);
  });

  it("offers reload or keep on a 412, and keeping sends only the own field against the new version", async () => {
    const { note, editing } = await setup();
    editing.form.content = "Meine Fassung";
    updateNote.mockRejectedValueOnce(new ApiError({ status: 412, code: "VERSION_CONFLICT", message: "conflict" }));

    expect(await editing.save()).toBeNull();
    expect(editing.conflict.value).toBe(true);
    expect(editing.failure.value).toBe("");
    expect(editing.form.content).toBe("Meine Fassung");

    // The reload brings the other change (here by hand; the query refetches in the app).
    note.value = { ...NOTE, name: "Von Mara umbenannt", version: 4, assetVersion: 6 } as FullNote;
    await nextTick();
    updateNote.mockResolvedValueOnce({ ...NOTE, name: "Von Mara umbenannt", content: "Meine Fassung", version: 5, assetVersion: 6 });

    // The form's own save sends nothing while the conflict is open: it asks for the choice.
    const calls = updateNote.mock.calls.length;
    expect(await editing.save()).toBeNull();
    expect(updateNote).toHaveBeenCalledTimes(calls);
    expect(editing.asked.value).toBe(1);

    await editing.keep(editing.save);
    await flushPromises();
    expect(updateNote).toHaveBeenLastCalledWith("c1", "n1", { content: "Meine Fassung", expectedVersion: 4, expectedAssetVersion: 6 });
    expect(editing.conflict.value).toBe(false);
    expect(editing.saved.value).toBe(true);
  });

  it("drops the input on reload", async () => {
    const { editing } = await setup();
    editing.form.content = "Meine Fassung";
    editing.reset();
    expect(editing.form.content).toBe(NOTE.content);
    expect(editing.dirty.value).toBe(false);
  });
});
