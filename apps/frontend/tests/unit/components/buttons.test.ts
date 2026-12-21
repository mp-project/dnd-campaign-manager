import { afterEach, describe, expect, it } from "vitest";

import BaseButton from "@/components/base/BaseButton.vue";
import CloseButton from "@/components/base/CloseButton.vue";
import IconButton from "@/components/base/IconButton.vue";

import { mountWithApp } from "../helpers/mount";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("buttons", () => {
  it("renders variant and size classes and the label", async () => {
    const { wrapper } = await mountWithApp(BaseButton, { props: { variant: "primary", size: "sm", label: "Ort erstellen" } });

    expect(wrapper.element.tagName).toBe("BUTTON");
    expect(wrapper.attributes("type")).toBe("button");
    expect(wrapper.classes()).toEqual(expect.arrayContaining(["btn", "btn-primary", "btn-sm"]));
    expect(wrapper.text()).toBe("Ort erstellen");
  });

  it("names itself for analytics by its icon or variant unless the page names it", async () => {
    const { wrapper: byIcon } = await mountWithApp(BaseButton, { props: { icon: "aktion-bearbeiten", label: "Bearbeiten" } });
    const { wrapper: byVariant } = await mountWithApp(BaseButton, { props: { variant: "primary", label: "Speichern" } });
    const { wrapper: named } = await mountWithApp(BaseButton, {
      props: { icon: "aktion-bearbeiten", label: "Bearbeiten" },
      attrs: { "data-track": "locations.edit" },
    });

    expect(byIcon.attributes("data-track")).toBe("button.aktion-bearbeiten");
    expect(byVariant.attributes("data-track")).toBe("button.primary");
    expect(named.attributes("data-track")).toBe("locations.edit");
  });

  it("renders a router link with `to`", async () => {
    const { wrapper } = await mountWithApp(BaseButton, { props: { to: "/kampagnen", label: "Kampagnen" } });

    expect(wrapper.element.tagName).toBe("A");
    expect(wrapper.attributes("href")).toBe("/kampagnen");
    expect(wrapper.attributes("type")).toBeUndefined();
  });

  it("gives icon-only buttons their label as aria-label and tooltip", async () => {
    const { wrapper } = await mountWithApp(IconButton, { props: { icon: "aktion-bearbeiten", label: "Ort bearbeiten" } });

    expect(wrapper.attributes("aria-label")).toBe("Ort bearbeiten");
    expect(wrapper.attributes("title")).toBe("Ort bearbeiten");
    expect(wrapper.classes()).toContain("btn-icon");
    expect(wrapper.find("use").attributes("href")).toMatch(/questaria\.svg#aktion-bearbeiten$/);
  });

  it("labels the close button in the active language", async () => {
    const de = await mountWithApp(CloseButton);
    const en = await mountWithApp(CloseButton, { locale: "en" });

    expect(de.wrapper.attributes("aria-label")).toBe("Schließen");
    expect(en.wrapper.attributes("aria-label")).toBe("Close");
  });
});

describe("BaseButton loading", () => {
  it("shows a spinner instead of the icon, stays enabled and ignores clicks while loading", async () => {
    const clicks: unknown[] = [];
    const { wrapper } = await mountWithApp(BaseButton, {
      props: { icon: "aktion-speichern", loading: true },
      attrs: { onClick: (event: unknown) => clicks.push(event) },
      slots: { default: () => "Speichern" },
    });
    const button = wrapper.find("button");

    expect(button.attributes("aria-busy")).toBe("true");
    expect(button.attributes("disabled")).toBeUndefined();
    expect(wrapper.find(".spinner").exists()).toBe(true);
    expect(wrapper.find("svg").exists()).toBe(false);
    await button.trigger("click");
    expect(clicks).toHaveLength(0);

    await wrapper.setProps({ loading: false });
    await button.trigger("click");
    expect(clicks).toHaveLength(1);
    expect(wrapper.find(".spinner").exists()).toBe(false);
    wrapper.unmount();
  });
});
