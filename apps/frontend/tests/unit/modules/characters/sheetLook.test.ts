import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { createI18n } from "vue-i18n";

import { classLookOf } from "@/modules/characters/classLook";
import LifeBar from "@/modules/characters/components/LifeBar.vue";

const lookOf = (code?: string) => classLookOf({ progress: { classes: code ? [{ code }] : [] } } as never);

describe("classLookOf", () => {
  it("gives a campaign's copy of a class the look of its source, unknown ones a common one", () => {
    expect(lookOf("wizard-2")).toBe(lookOf("wizard"));
    expect(lookOf("barbarian")).not.toBe(lookOf("wizard"));
    expect(lookOf("blood-hunter")).toBe(lookOf());
  });
});

describe("LifeBar", () => {
  const i18n = createI18n({ legacy: false, locale: "de", messages: { de: {} }, missingWarn: false, fallbackWarn: false });
  it("lets the amount rise whenever hit points change, until it has faded", async () => {
    const bar = mount(LifeBar, { props: { hp: 8, max: 8, temp: 3 }, global: { plugins: [i18n] } });
    expect(bar.find(".rise").exists()).toBe(false);

    await bar.setProps({ hp: 6, temp: 0 });
    expect(bar.get(".rise").text()).toBe("−5");
    expect(bar.find(".is-damage").exists()).toBe(true);

    await bar.get(".rise").trigger("animationend");
    expect(bar.find(".rise").exists()).toBe(false);

    await bar.setProps({ hp: 8 });
    expect(bar.get(".rise").text()).toBe("+2");
    expect(bar.find(".is-heal").exists()).toBe(true);
  });
});
