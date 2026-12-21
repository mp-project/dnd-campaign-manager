import { describe, expect, it } from "vitest";

import { toAppLocation, toBrowserLocation } from "@/core/campaign/library";

describe("library addresses", () => {
  it("shows library pages at /bibliothek/<kind> and routes them as campaign pages", () => {
    expect(toBrowserLocation("/k/bibliothek/kompendium/gegenstaende")).toBe("/bibliothek/gegenstaende");
    expect(toBrowserLocation("/k/bibliothek/welt/orte/abc/bearbeiten?x=1#h")).toBe("/bibliothek/orte/abc/bearbeiten?x=1#h");
    expect(toAppLocation("/bibliothek/orte/abc/bearbeiten?x=1#h")).toBe("/k/bibliothek/welt/orte/abc/bearbeiten?x=1#h");
    expect(toAppLocation("/bibliothek/musik")).toBe("/k/bibliothek/abenteuer/musik");
  });

  it("leaves other addresses alone", () => {
    expect(toBrowserLocation("/k/abc-kampagne/kompendium/gegenstaende")).toBe("/k/abc-kampagne/kompendium/gegenstaende");
    expect(toBrowserLocation("/k/bibliothek/einstellungen")).toBe("/k/bibliothek/einstellungen");
    expect(toAppLocation("/bibliothek")).toBe("/bibliothek");
    expect(toAppLocation("/bibliothek/veroeffentlichen")).toBe("/bibliothek/veroeffentlichen");
    expect(toAppLocation("/bibliothek/zauberei")).toBe("/bibliothek/zauberei");
  });
});
