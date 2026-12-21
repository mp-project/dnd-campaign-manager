import { flushPromises } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

import { ApiError } from "@/core/api/errors";
import FormField from "@/components/base/FormField.vue";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { mountWithApp } from "../../helpers/mount";

type Form = { name: string; text: string; tags: string[] };

async function setup() {
  const stored = ref<Form | null>({ name: "Rovan", text: "Hauptmann", tags: ["npc"] });
  const key = ref("n1");
  let editing!: ReturnType<typeof useVersionedForm<Form>>;
  await mountWithApp(
    defineComponent({
      setup() {
        editing = useVersionedForm<Form>({
          stored: () => stored.value,
          blank: () => ({ name: "", text: "", tags: [] }),
          key: () => key.value,
        });
        return () => h("div");
      },
    }),
  );
  return { stored, key, editing };
}

const conflict = () => new ApiError({ status: 412, code: "VERSION_CONFLICT", message: "conflict" });

describe("versioned form", () => {
  it("marks every FormField below it by its name, without wiring", async () => {
    const stored = ref<Form | null>({ name: "Rovan", text: "Hauptmann", tags: [] });
    let editing!: ReturnType<typeof useVersionedForm<Form>>;
    // The form's fields sit in a child component, like NoteFields in the note editor.
    const Fields = defineComponent({
      setup: () => () => [
        h(FormField, { label: "Name", name: "name" }, () => h("input")),
        h(FormField, { label: "Text", name: "text" }, () => h("textarea")),
      ],
    });
    const { wrapper } = await mountWithApp(
      defineComponent({
        setup() {
          editing = useVersionedForm<Form>({ stored: () => stored.value, blank: () => ({ name: "", text: "", tags: [] }) });
          return () => h(Fields);
        },
      }),
    );
    editing.form.text = "Meine Fassung";
    stored.value = { name: "Rovan", text: "Fassung von Mara", tags: [] };
    await nextTick();
    await nextTick();

    const marked = wrapper.findAll(".conflict-field");
    expect(marked).toHaveLength(1);
    expect(marked[0]!.find("textarea").exists()).toBe(true);
  });

  it("lets newer stored data fill untouched fields only, keeping what was typed", async () => {
    const { stored, editing } = await setup();
    editing.form.text = "Hauptmann der Wache, bestechlich";
    expect(editing.dirty.value).toBe(true);

    stored.value = { name: "Rovan der Ältere", text: "Hauptmann (neu)", tags: ["npc", "wache"] };
    await nextTick();

    expect(editing.form).toEqual({ name: "Rovan der Ältere", text: "Hauptmann der Wache, bestechlich", tags: ["npc", "wache"] });
    expect(editing.changedKeys()).toEqual(["text"]);
  });

  it("reports a conflict at once when somebody else changes a field being typed in", async () => {
    const { stored, editing } = await setup();
    editing.form.text = "Meine Fassung";
    stored.value = { name: "Rovan", text: "Fassung von Mara", tags: ["npc"] };
    await nextTick();

    expect(editing.conflict.value).toBe(true);
    expect(editing.conflictFields.value).toEqual(["text"]);
    expect(editing.form.text).toBe("Meine Fassung");
    // "Reload" takes Mara's text, "keep" would send mine on purpose.
    editing.discard();
    expect(editing.form.text).toBe("Fassung von Mara");
    expect(editing.conflict.value).toBe(false);
    expect(editing.conflictFields.value).toEqual([]);
  });

  it("settles the conflict when the own input is taken back: the field takes the other change", async () => {
    const { stored, editing } = await setup();
    editing.form.text = "Meine Fassung";
    stored.value = { name: "Rovan", text: "Fassung von Mara", tags: ["npc"] };
    await nextTick();
    expect(editing.conflictFields.value).toEqual(["text"]);

    // Typed back to where it started: nothing of one's own is left.
    editing.form.text = "Hauptmann";
    await nextTick();
    expect(editing.form.text).toBe("Fassung von Mara");
    expect(editing.conflictFields.value).toEqual([]);
    expect(editing.conflict.value).toBe(false);
    expect(editing.dirty.value).toBe(false);
  });

  it("settles as well when the input becomes the other change, and keeps other marks", async () => {
    const { stored, editing } = await setup();
    editing.form.name = "Rovan II";
    editing.form.text = "Meine Fassung";
    stored.value = { name: "Rovan III", text: "Fassung von Mara", tags: ["npc"] };
    await nextTick();
    expect(editing.conflictFields.value).toEqual(["name", "text"]);

    editing.form.text = "Fassung von Mara";
    await nextTick();
    expect(editing.conflictFields.value).toEqual(["name"]);
    expect(editing.conflict.value).toBe(true);
  });

  it("starts afresh for something else, and discards on request", async () => {
    const { stored, key, editing } = await setup();
    editing.form.name = "Getippt";
    key.value = "n2";
    stored.value = { name: "Mara", text: "", tags: [] };
    await nextTick();
    expect(editing.form.name).toBe("Mara");
    expect(editing.dirty.value).toBe(false);

    editing.form.text = "Getippt";
    editing.discard();
    expect(editing.form.text).toBe("");
  });

  it("keeps every input on a 412, reloads and reports the conflict instead of an error", async () => {
    const { stored, editing } = await setup();
    editing.form.text = "Meine Fassung";
    const reload = vi.fn(async () => {
      stored.value = { name: "Rovan (von Mara)", text: "Hauptmann", tags: ["npc"] };
    });

    const result = await editing.submit(() => Promise.reject(conflict()), { reload });
    await flushPromises();

    expect(result).toBeNull();
    expect(reload).toHaveBeenCalledOnce();
    expect(editing.conflict.value).toBe(true);
    expect(editing.failure.value).toBe("");
    expect(editing.form.text).toBe("Meine Fassung");
    expect(editing.form.name).toBe("Rovan (von Mara)");
    // Mara changed the name only, which wasn't typed in: no field to mark.
    expect(editing.conflictFields.value).toEqual([]);
    // "Keep my change" sends only what still differs from the new version.
    expect(editing.changedKeys()).toEqual(["text"]);
  });

  it("sends nothing while a conflict is open: the save asks for a choice, only keep sends", async () => {
    const { stored, editing } = await setup();
    editing.form.text = "Meine Fassung";
    stored.value = { name: "Rovan", text: "Fassung von Mara", tags: ["npc"] };
    await nextTick();
    expect(editing.conflict.value).toBe(true);

    const send = vi.fn(async () => ({ name: "Rovan", text: "Meine Fassung", tags: ["npc"] }));
    const save = () => editing.submit(send, { reload: async () => undefined });

    expect(await save()).toBeNull();
    expect(send).not.toHaveBeenCalled();
    expect(editing.asked.value).toBe(1);
    expect(editing.conflict.value).toBe(true);
    expect(editing.conflictFields.value).toEqual(["text"]);
    expect(editing.form.text).toBe("Meine Fassung");

    // "Keep my change" runs the same save and may send over the other change.
    expect(await editing.keep(save)).toEqual({ name: "Rovan", text: "Meine Fassung", tags: ["npc"] });
    expect(send).toHaveBeenCalledOnce();
    expect(editing.conflict.value).toBe(false);
    expect(editing.conflictFields.value).toEqual([]);

    // The permission went with that save: the next conflict asks again.
    editing.form.text = "Noch einmal";
    stored.value = { name: "Rovan", text: "Wieder Mara", tags: ["npc"] };
    await nextTick();
    expect(await save()).toBeNull();
    expect(send).toHaveBeenCalledOnce();
    expect(editing.asked.value).toBe(2);

    editing.discard();
    expect(editing.asked.value).toBe(0);
  });

  it("takes the stored answer to its own save without a conflict and keeps what was typed since", async () => {
    const { stored, editing } = await setup();
    editing.form.text = "Neuer Text  ";
    await editing.submit(async () => "ok", { reload: async () => undefined });
    expect(editing.unsaved.value).toBe(false);
    editing.form.name = "Danach getippt";
    expect(editing.unsaved.value).toBe(true);
    stored.value = { ...stored.value!, text: "Neuer Text" };
    await nextTick();
    expect(editing.conflict.value).toBe(false);
    expect(editing.form.text).toBe("Neuer Text");
    expect(editing.form.name).toBe("Danach getippt");
    expect(editing.unsaved.value).toBe(true);
  });

  it("names other errors in German and keeps the input as well", async () => {
    const { editing } = await setup();
    editing.form.name = "Neu";
    await editing.submit(() => Promise.reject(new ApiError({ status: 403, code: "FORBIDDEN", message: "no" })), {
      reload: async () => undefined,
    });
    expect(editing.conflict.value).toBe(false);
    expect(editing.failure.value).not.toBe("");
    expect(editing.form.name).toBe("Neu");
  });

  it("forgets 'saved' with the next change and is busy while sending", async () => {
    const { stored, editing } = await setup();
    let finish!: (value: Form) => void;
    const sending = editing.submit(() => new Promise<Form>((resolve) => (finish = resolve)), { reload: async () => undefined });
    expect(editing.busy.value).toBe(true);
    // The request goes out once saves before it are through (none here).
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    finish({ name: "Rovan", text: "Hauptmann", tags: ["npc"] });
    await sending;
    stored.value = { name: "Rovan", text: "Hauptmann", tags: ["npc"] };
    await nextTick();
    expect(editing.busy.value).toBe(false);
    expect(editing.saved.value).toBe(true);

    editing.form.name = "Rovan II";
    await nextTick();
    expect(editing.saved.value).toBe(false);
  });
});
