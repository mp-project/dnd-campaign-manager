import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

import FormField from "@/components/base/FormField.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";

import { mountWithApp } from "../helpers/mount";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("form fields", () => {
  it("marks a field somebody else changed meanwhile, without remounting the input", async () => {
    const conflict = ref(false);
    const { wrapper } = await mountWithApp(
      defineComponent({
        setup: () => () =>
          h(FormField, { label: "Text", hint: "Mit @ erwähnen", conflict: conflict.value }, {
            default: (field: { id: string; describedby?: string }) =>
              h(TextInput, { id: field.id, modelValue: "Meine Fassung", "aria-describedby": field.describedby }),
          }),
      }),
    );
    const input = wrapper.find("input").element;
    expect(wrapper.find(".conflict-tag").exists()).toBe(false);

    conflict.value = true;
    await nextTick();
    const tag = wrapper.find(".conflict-tag");
    expect(tag.text()).toBe("Konflikt · von anderen geändert");
    expect(wrapper.find(".conflict-field").exists()).toBe(true);
    // Same element: focus and cursor survive when the mark appears while typing.
    expect(wrapper.find("input").element).toBe(input);
    // Read out with the field, together with the hint.
    expect(input.getAttribute("aria-describedby")?.split(" ")).toEqual([tag.attributes("id"), expect.stringMatching(/-hint$/)]);
  });

  it("connects label, input and error through FormField", async () => {
    const Field = defineComponent({
      setup: () => () =>
        h(FormField, { label: "Name", error: "Bitte ausfüllen.", required: true }, {
          default: (field: { id: string; invalid: boolean; describedby?: string }) =>
            h(TextInput, { id: field.id, invalid: field.invalid, "aria-describedby": field.describedby }),
        }),
    });
    const { wrapper } = await mountWithApp(Field);
    const input = wrapper.find("input");

    expect(wrapper.find("label").attributes("for")).toBe(input.attributes("id"));
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(wrapper.find(`#${input.attributes("aria-describedby")}`).text()).toBe("Bitte ausfüllen.");
  });

  it("marks required fields and keeps hint and error both describing the input", async () => {
    const Field = defineComponent({
      setup: () => () =>
        h(FormField, { label: "Name", hint: "So heißt du am Tisch.", error: "Bitte ausfüllen.", required: true }, {
          default: (field: { id: string; invalid: boolean; describedby?: string; required: boolean }) =>
            h(TextInput, {
              id: field.id,
              invalid: field.invalid,
              "aria-describedby": field.describedby,
              "aria-required": field.required || undefined,
            }),
        }),
    });
    const { wrapper } = await mountWithApp(Field);
    const input = wrapper.find("input");

    expect(input.attributes("aria-required")).toBe("true");
    expect(input.attributes("required")).toBeUndefined();
    const described = input.attributes("aria-describedby")!.split(" ").map((id) => wrapper.find(`#${id}`).text());
    expect(described).toEqual(["Bitte ausfüllen.", "So heißt du am Tisch."]);
  });

  it("puts class on the wrapper and other attributes on the input", async () => {
    const { wrapper } = await mountWithApp(TextInput, {
      props: { unit: "kg" },
      attrs: { class: "w-40", autocomplete: "off", "aria-label": "Gewicht" },
    });

    expect(wrapper.classes()).toContain("w-40");
    expect(wrapper.find("input").attributes()).toMatchObject({ autocomplete: "off", "aria-label": "Gewicht" });
    expect(wrapper.find("input").classes()).not.toContain("w-40");
    expect(wrapper.text()).toContain("kg");
  });




  it("keeps the stepper within its bounds", async () => {
    const value = ref(2);
    const Stepper = defineComponent({
      setup: () => () =>
        h(NumberStepper, { label: "Fackeln", min: 1, max: 3, modelValue: value.value, "onUpdate:modelValue": (next: number) => (value.value = next) }),
    });
    const { wrapper } = await mountWithApp(Stepper);
    const [decrease, increase] = wrapper.findAll("button");

    expect(increase!.attributes("aria-label")).toBe("Fackeln erhöhen");
    await increase!.trigger("click");
    await nextTick();
    expect(value.value).toBe(3);
    expect(increase!.attributes("disabled")).toBeDefined();
    await decrease!.trigger("click");
    await decrease!.trigger("click");
    await nextTick();
    expect(value.value).toBe(1);
  });

  it("switches segments and toggles as radio group and switch", async () => {
    const segmented = await mountWithApp(SegmentedControl, {
      props: { label: "Dichte", modelValue: "a", options: [{ value: "a", label: "Komfortabel" }, { value: "b", label: "Kompakt" }] },
    });
    await segmented.wrapper.findAll("[role=radio]")[1]!.trigger("click");
    expect(segmented.wrapper.emitted("update:modelValue")).toEqual([["b"]]);

    const toggle = await mountWithApp(ToggleSwitch, { props: { label: "Push", modelValue: false } });
    expect(toggle.wrapper.find("[role=switch]").attributes("aria-checked")).toBe("false");
    await toggle.wrapper.find("[role=switch]").trigger("click");
    expect(toggle.wrapper.emitted("update:modelValue")).toEqual([[true]]);
  });
});
