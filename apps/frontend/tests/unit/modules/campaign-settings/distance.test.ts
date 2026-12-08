import { describe, expect, it } from "vitest";

import { feetOfMetres, metresOfFeet } from "@/modules/campaign-settings/distance";

describe("distance units", () => {
  it("converts at the table's rate of 5 feet = 1.5 m", () => {
    expect(metresOfFeet(30)).toBe(9);
    expect(metresOfFeet(25)).toBe(7.5);
    expect(metresOfFeet(120)).toBe(36);
    expect(feetOfMetres(9)).toBe(30);
    expect(feetOfMetres(9.5)).toBe(32);
  });

  it("brings every whole number of feet back unchanged", () => {
    for (let feet = 0; feet <= 1000; feet += 1) expect(feetOfMetres(metresOfFeet(feet))).toBe(feet);
  });
});
