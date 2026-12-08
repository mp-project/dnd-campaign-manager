import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createEntitlementsPort, ENTITLEMENTS, PLANS } from "#core/entitlements/index";

describe("entitlements", () => {
  it("gives every account the Free plan until a plan source says otherwise", async () => {
    const port = createEntitlementsPort();

    expect(await port.planOf("a")).toBe("FREE");
    expect((await port.forAccount("a"))["media.campaignBytes"]).toBe(ENTITLEMENTS["media.campaignBytes"].values.FREE);

    port.registerPlanSource({ findPlan: async (accountId) => (accountId === "b" ? "PRO" : null) });

    expect(await port.planOf("a")).toBe("FREE");
    expect((await port.forAccount("b"))["media.openUploads"]).toBe(10);
  });

  it("takes exactly one plan source", () => {
    const port = createEntitlementsPort();
    const source = { findPlan: async () => null };

    port.registerPlanSource(source);

    expect(() => port.registerPlanSource(source)).toThrow("already registered");
  });

  it("never lowers a value from one plan to the next", () => {
    for (const [key, definition] of Object.entries(ENTITLEMENTS)) {
      const values = PLANS.map((plan) => definition.values[plan]);

      expect({ key, values }).toEqual({ key, values: [...values].sort((a, b) => a - b) });
    }
  });

  it("allows no file larger than the virus scanner checks", () => {
    const conf = readFileSync(join(__dirname, "../../../../deploy/files/clamav/clamd.conf"), "utf8");
    const megabytes = Number(/^StreamMaxLength (\d+)M$/m.exec(conf)?.[1]);

    expect(megabytes).toBeGreaterThan(0);

    for (const [key, definition] of Object.entries(ENTITLEMENTS)) {
      if (!key.startsWith("media.fileBytes.")) continue;

      for (const plan of PLANS) {
        expect({ key, plan, fits: definition.values[plan] <= megabytes * 1024 * 1024 }).toEqual({ key, plan, fits: true });
      }
    }
  });
});
