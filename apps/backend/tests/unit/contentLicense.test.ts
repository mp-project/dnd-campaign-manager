import { ContentLicenseSchema, countLicenses, OwnContentLicenseSchema } from "#core/content/license";

describe("content licences", () => {
  it("prescribes the SRD's attribution and asks for one where the licence names an author", () => {
    expect(ContentLicenseSchema.safeParse({ code: "SRD_5_2_1", attribution: null }).success).toBe(true);
    expect(ContentLicenseSchema.safeParse({ code: "SRD_5_2_1", attribution: "Wizards" }).success).toBe(false);
    expect(ContentLicenseSchema.safeParse({ code: "CC_BY_SA_4_0", attribution: "  " }).success).toBe(false);
    expect(ContentLicenseSchema.safeParse({ code: "CC0_1_0", attribution: null }).success).toBe(true);
    expect(OwnContentLicenseSchema.safeParse({ code: "SRD_5_1", attribution: null }).success).toBe(false);
  });

  it("counts each licence with its attribution, most used first", () => {
    const srd = { code: "SRD_5_1", attribution: null } as const;

    expect(
      countLicenses([{ code: "CC_BY_4_0", attribution: "A" }, srd, null, srd, { code: "CC_BY_4_0", attribution: "B" }]),
    ).toEqual([
      { ...srd, count: 2 },
      { code: "CC_BY_4_0", attribution: "A", count: 1 },
      { code: "CC_BY_4_0", attribution: "B", count: 1 },
    ]);
  });
});
