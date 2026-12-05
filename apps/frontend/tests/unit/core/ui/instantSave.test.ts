import { flushPromises } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

import FieldSaveState from "@/components/base/FieldSaveState.vue";
import { ApiError } from "@/core/api/errors";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { mountWithApp } from "../../helpers/mount";

/** A settings form: two choices that save at once, one text that waits for the button. */
type Form = { status: string; shared: boolean; name: string };
type Stored = Form & { version: number };

const conflict = () => new ApiError({ status: 412, code: "VERSION_CONFLICT", message: "conflict" });
const offline = () => new ApiError({ status: 503, code: "SERVICE_UNAVAILABLE", message: "down" });

/**
 * A fake server: `send` stores one field against the version (412 on a stale one) and puts the
 * answer into `stored` like a page's `setQueryData`; `fail` makes the next sends fail.
 */
async function setup() {
  const stored = ref<Stored>({ status: "ACTIVE", shared: true, name: "Elaria", version: 1 });
  const failures: Error[] = [];
  const sent: Array<{ key: string; value: unknown; version: number }> = [];
  let seenVersion = 1;
  const send = vi.fn(async (key: string, value: unknown) => {
    sent.push({ key, value, version: seenVersion });
    await Promise.resolve();
    const failure = failures.shift();
    if (failure) throw failure;
    if (seenVersion !== stored.value.version) throw conflict();
    stored.value = { ...stored.value, [key]: value, version: stored.value.version + 1 };
    seenVersion = stored.value.version;
  });
  const reload = vi.fn(async () => {
    seenVersion = stored.value.version;
  });
  let editing!: ReturnType<typeof useVersionedForm<Form>>;
  const { wrapper } = await mountWithApp(
    defineComponent({
      setup() {
        editing = useVersionedForm<Form>({
          stored: () => ({ status: stored.value.status, shared: stored.value.shared, name: stored.value.name }),
          blank: () => ({ status: "", shared: false, name: "" }),
          instant: { keys: ["status", "shared"], send, reload },
        });
        return () => h(FieldSaveState, { name: "shared" });
      },
    }),
  );
  /** Somebody else saves, so the version the form knows is stale. */
  const changeElsewhere = (changes: Partial<Form>) => {
    stored.value = { ...stored.value, ...changes, version: stored.value.version + 1 };
  };
  return { stored, editing, send, reload, sent, failures, wrapper, changeElsewhere };
}

describe("instant save", () => {
  it("sends a changed choice by itself and tells at the field", async () => {
    const { stored, editing, sent, wrapper } = await setup();
    editing.form.shared = false;
    await nextTick();
    expect(editing.fieldSaves.shared).toEqual({ status: "saving" });
    // While it is on its way there is nothing to save or to lose.
    expect(editing.dirty.value).toBe(false);
    expect(wrapper.text()).toContain("Speichert");

    await flushPromises();
    expect(sent).toEqual([{ key: "shared", value: false, version: 1 }]);
    expect(stored.value.shared).toBe(false);
    expect(editing.fieldSaves.shared).toEqual({ status: "saved" });
    expect(wrapper.text()).toContain("Gespeichert");
    expect(editing.dirty.value).toBe(false);
    expect(editing.unsaved.value).toBe(false);
  });

  it("leaves texts to the button and sends nothing for what arrives from elsewhere", async () => {
    const { editing, send, changeElsewhere } = await setup();
    editing.form.name = "Elaria II";
    changeElsewhere({ status: "PAUSED" });
    await flushPromises();
    expect(send).not.toHaveBeenCalled();
    expect(editing.form.status).toBe("PAUSED");
    expect(editing.dirty.value).toBe(true);
  });

  it("keeps a choice that failed, so the button sends it with the rest", async () => {
    const { editing, failures, wrapper } = await setup();
    failures.push(offline());
    editing.form.shared = false;
    await flushPromises();

    expect(editing.form.shared).toBe(false);
    expect(editing.fieldSaves.shared?.status).toBe("failed");
    expect(wrapper.text()).toContain("Nicht gespeichert");
    expect(editing.dirty.value).toBe(true);
    expect(editing.unsaved.value).toBe(true);

    const button = vi.fn(async () => editing.changedKeys());
    await editing.submit(button, { reload: async () => undefined });
    expect(await button.mock.results[0]!.value).toEqual(["shared"]);
    expect(editing.fieldSaves.shared).toBeUndefined();
  });

  it("tries once more after a 412 when only other fields changed meanwhile", async () => {
    const { stored, editing, sent, reload, changeElsewhere } = await setup();
    changeElsewhere({ name: "Elaria (von Mara)" });
    // The form doesn't know the newer version yet (as if realtime were late).
    editing.form.status = "PAUSED";
    await flushPromises();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(sent.map((entry) => entry.version)).toEqual([1, 2]);
    expect(stored.value.status).toBe("PAUSED");
    expect(editing.fieldSaves.status).toEqual({ status: "saved" });
    expect(editing.conflict.value).toBe(false);
  });

  it("asks instead when somebody else chose the same field", async () => {
    const { stored, editing, send } = await setup();
    editing.form.status = "PAUSED";
    // Mara's choice arrives while mine is still on its way, against the version I knew.
    stored.value = { ...stored.value, status: "COMPLETED", version: 2 };
    await flushPromises();

    expect(send).toHaveBeenCalledTimes(1);
    expect(editing.conflict.value).toBe(true);
    expect(editing.conflictFields.value).toEqual(["status"]);
    expect(editing.fieldSaves.status).toBeUndefined();
    expect(editing.form.status).toBe("PAUSED");
  });

  it("lets the button wait for a choice on its way, so it reads what that one left", async () => {
    const { stored, editing } = await setup();
    editing.form.name = "Elaria II";
    editing.form.shared = false;
    await nextTick();
    let versionSeen = 0;
    await editing.submit(
      async () => {
        versionSeen = stored.value.version;
      },
      { reload: async () => undefined },
    );
    expect(versionSeen).toBe(2);
  });
});
