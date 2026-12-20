import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";

import SelectInput from "@/components/base/SelectInput.vue";

import { mountWithApp } from "../helpers/mount";
import { chooseOption } from "../helpers/select";

const OPTIONS = [
  { value: "city", label: "Stadt" },
  { value: "cave", label: "Höhle", disabled: true },
  { value: "harbour", label: "Hafen" },
  { value: "street", label: "Straße" },
];

async function open(initial = "", attrs: Record<string, unknown> = {}) {
  const value = ref(initial);
  const outside = vi.fn();
  const { wrapper } = await mountWithApp(
    defineComponent({
      setup: () => () =>
        h("div", { onKeydown: outside }, [
          h(SelectInput<string>, { modelValue: value.value, options: OPTIONS, placeholder: "Art wählen", ...attrs, "onUpdate:modelValue": (next: unknown) => (value.value = next as string) }),
        ]),
    }),
  );
  const field = wrapper.find("[role=combobox]");
  const current = () => wrapper.find("[data-current]").text();
  return { wrapper, value, field, current, outside };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("SelectInput", () => {
  it("shows the placeholder, then the chosen option, and marks it in the list", async () => {
    const { wrapper, value, field } = await open();
    expect(field.text()).toBe("Art wählen");

    await chooseOption(field.element, "harbour");
    expect(value.value).toBe("harbour");
    expect(field.text()).toBe("Hafen");
    expect(field.attributes("aria-expanded")).toBe("false");

    await field.trigger("click");
    expect(wrapper.find("[aria-selected=true]").text()).toBe("Hafen");
  });

  it("is used by keyboard: arrows pass disabled options, letters jump, Enter chooses without reaching the form", async () => {
    const { value, field, current, outside } = await open();
    await field.trigger("keydown", { key: "ArrowDown" });
    expect(current()).toBe("Stadt");
    await field.trigger("keydown", { key: "ArrowDown" });
    expect(current()).toBe("Hafen");
    expect(field.attributes("aria-activedescendant")).toBeTruthy();
    await field.trigger("keydown", { key: "s" });
    expect(current()).toBe("Straße");

    outside.mockClear();
    await field.trigger("keydown", { key: "Enter" });
    expect(value.value).toBe("street");
    expect(outside).not.toHaveBeenCalled();
  });

  it("closes on Escape, used up for overlays around it, and on a press elsewhere, without choosing", async () => {
    const { value, field, outside } = await open("city");
    await field.trigger("click");
    await field.trigger("keydown", { key: "Escape" });
    expect((outside.mock.calls.at(-1)![0] as KeyboardEvent).defaultPrevented).toBe(true);
    expect(field.attributes("aria-expanded")).toBe("false");

    await field.trigger("click");
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await vi.waitFor(() => expect(field.attributes("aria-expanded")).toBe("false"));
    expect(value.value).toBe("city");
  });

  it("chooses no disabled option and stays closed while disabled", async () => {
    const { wrapper, value, field } = await open("city");
    await field.trigger("click");
    await wrapper.find("[data-value=cave]").trigger("click");
    expect(value.value).toBe("city");

    const disabled = await open("city", { disabled: true });
    await disabled.field.trigger("keydown", { key: "ArrowDown" });
    expect(disabled.wrapper.find("[role=listbox]").exists()).toBe(false);
  });
});
