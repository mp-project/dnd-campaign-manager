import { describe, expect, it } from "vitest";

import LicenseNote from "@/components/content/LicenseNote.vue";
import { partsWithLinks } from "@/core/content/license";

import { mountWithApp } from "../helpers/mount";

describe("LicenseNote", () => {
  it("shows the SRD's prescribed attribution word for word and that the content was adapted", async () => {
    const { wrapper } = await mountWithApp(LicenseNote, { props: { licenses: [{ code: "SRD_5_1", attribution: null }] } });

    expect(wrapper.find("summary").text()).toBe("Lizenz: SRD 5.1 (CC BY 4.0)");
    expect(wrapper.text()).toContain(
      "Dieses Werk enthält Material aus dem Systemreferenzdokument 5.1 („SRD 5.1”) von Wizards of the Coast LLC, das unter https://dnd.wizards.com/de/resources/systems-reference-document verfügbar ist.",
    );
    expect(wrapper.text()).toContain("aufbereitet");
    expect(wrapper.findAll("a").map((link) => link.attributes("href"))).toEqual([
      "https://dnd.wizards.com/de/resources/systems-reference-document",
      "https://creativecommons.org/licenses/by/4.0/legalcode.de",
    ]);
  });

  it("names the author and how much of a package carries each licence", async () => {
    const { wrapper } = await mountWithApp(LicenseNote, {
      props: {
        licenses: [
          { code: "SRD_5_2_1", attribution: null, count: 12 },
          { code: "CC_BY_4_0", attribution: "Lea", count: 1 },
        ],
      },
    });

    expect(wrapper.text()).toContain("12 Inhalte");
    expect(wrapper.text()).toContain("1 Inhalt");
    expect(wrapper.text()).toContain("Lea");
  });

  it("leaves the punctuation after an address out of the link", () => {
    expect(partsWithLinks("Siehe https://example.com/a).")).toEqual([
      { text: "Siehe ", href: null },
      { text: "https://example.com/a", href: "https://example.com/a" },
      { text: ").", href: null },
    ]);
  });
});
