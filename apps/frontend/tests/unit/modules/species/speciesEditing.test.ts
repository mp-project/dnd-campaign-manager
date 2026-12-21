import { describe, expect, it } from "vitest";

import { ApiError } from "@/core/api/errors";
import { blankForm, blankSpeciesGrant, changesOf, checkSpecies, createBodyOf, refusalOf, type SpeciesForm } from "@/modules/species/speciesEditing";

const FEATURE = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function valid(): SpeciesForm {
  return { ...blankForm(), name: "Tiefling" };
}

describe("checkSpecies", () => {
  it("accepts a new species with a name", () => {
    expect([...checkSpecies(valid()).keys()]).toEqual([]);
  });

  it("needs a size, a walking speed and own lifespans when they are chosen", () => {
    const form = { ...valid(), sizes: [], walk: "0", lifespanMode: "SPECIES_SPECIFIC" as const };
    const issues = checkSpecies(form);
    expect(issues.get("sizes")?.key).toBe("sizeRequired");
    expect(issues.get("walk")?.key).toBe("range");
    expect(issues.get("lifespanMode")?.key).toBe("lifespanRequired");
  });

  it("refuses ages that decrease", () => {
    const form = { ...valid(), lifespanMode: "SPECIES_SPECIFIC" as const, adulthoodAge: "100", typicalLifespan: "80" };
    expect(checkSpecies(form).get("typicalLifespan")?.key).toBe("ageOrder");
  });

  it("keeps groups variants belong to and their grant keys", () => {
    const form = { ...valid(), featureGrants: [{ ...blankSpeciesGrant([]), featureAssetId: FEATURE }] };
    const key = form.featureGrants[0]!.key;
    const issues = checkSpecies(form, [{ variantGroupCode: "lineage", featureGrants: [{ key }] }]);
    expect(issues.get("variantGroups")?.key).toBe("groupInUse");
    expect(issues.get("featureGrants.0.featureAssetId")?.key).toBe("grantKeyTaken");
  });

  it("changes only features the species grants, not earlier", () => {
    const base = { ...blankSpeciesGrant([]), featureAssetId: FEATURE, level: "5" };
    const upgrade = { ...blankSpeciesGrant([base]), featureAssetId: OTHER, operation: "UPGRADE" as const, targetFeatureAssetId: FEATURE, level: "3" };
    expect(checkSpecies({ ...valid(), featureGrants: [base, upgrade] }).get("featureGrants.1.level")?.key).toBe("beforeTarget");
    const stray = { ...upgrade, targetFeatureAssetId: "33333333-3333-4333-8333-333333333333" };
    expect(checkSpecies({ ...valid(), featureGrants: [base, stray] }).get("featureGrants.1.targetFeatureAssetId")?.key).toBe("targetNotGranted");
  });
});

describe("changesOf", () => {
  it("sends every definition part once one changes", () => {
    const before = valid();
    const changes = changesOf({ ...before, walk: "35" }, before);
    expect(Object.keys(changes).sort()).toEqual(
      ["ageProfile", "featureGrants", "movementModes", "physicalProfile", "sizeOptions", "textSections", "variantGroups"].sort(),
    );
    expect(changes.movementModes?.[0]).toEqual({ mode: "WALK", distanceFeet: 35, isBase: true });
  });

  it("empties lifespans the ruleset gives", () => {
    const before = { ...valid(), lifespanMode: "SPECIES_SPECIFIC" as const, typicalLifespan: "80" };
    const changes = changesOf({ ...before, lifespanMode: "RULESET_DEFAULT" }, before);
    expect(changes.lifespanMode).toBe("RULESET_DEFAULT");
    expect(changes.ageProfile).toBeNull();
  });
});

describe("createBodyOf", () => {
  it("sends what the form stands for without empty values", () => {
    const body = createBodyOf({ ...valid(), summary: "  ", sizes: ["MEDIUM"], walk: "30", movements: [{ mode: "FLY", likeWalking: true, distance: "" }] });
    expect(body).toMatchObject({
      name: "Tiefling",
      sizeOptions: [{ size: "MEDIUM", isDefault: true, displayOrder: 0 }],
      movementModes: [
        { mode: "WALK", distanceFeet: 30, isBase: true },
        { mode: "FLY", distanceFeet: null, isBase: false },
      ],
    });
    expect(body).not.toHaveProperty("summary");
    expect(body).not.toHaveProperty("ageProfile");
    expect(body).not.toHaveProperty("description");
  });
});

describe("refusalOf", () => {
  const refused = (status: number, details: unknown) =>
    new ApiError({ status, code: status === 400 ? "VALIDATION_ERROR" : "CONFLICT", message: "", details });

  it("names a taken code", () => {
    expect(refusalOf(refused(409, { reason: "codeTaken" }))).toEqual({ codeTaken: true });
  });

  it("points schema issues and feature rules at their fields and grant rows", () => {
    expect(refusalOf(refused(400, [{ instancePath: "/featureGrants/1/minimumCharacterLevel" }, { instancePath: "/name" }]))).toEqual({
      fields: ["featureGrants", "name"],
      parts: ["featureGrants.1.level"],
      forbidden: {},
      variants: [],
    });
    expect(refusalOf(refused(409, { issues: [{ path: ["featureGrants", 0, "featureAssetId"] }] }))).toEqual({
      fields: ["featureGrants"],
      parts: ["featureGrants.0.featureAssetId"],
      forbidden: {},
      variants: [],
    });
  });

  it("names the variants that no longer fit", () => {
    const refusal = refusalOf(refused(409, { issues: [{ path: ["variants", "drow", "featureGrants", 0, "targetFeatureAssetId"] }] }));
    expect(refusal).toMatchObject({ fields: [], variants: ["drow"] });
  });

  it("names the rule a forbidden feature breaks at its row", () => {
    expect(
      refusalOf(
        refused(409, {
          issues: [
            { path: ["featureGrants", 0, "featureAssetId"], code: "USES_CLASS_LEVEL" },
            { path: ["featureGrants", 2, "featureAssetId"], code: "RAISES_ABILITY_SCORE" },
            { path: ["featureGrants", 3, "featureAssetId"], code: "SOMETHING_NEW" },
          ],
        }),
      ),
    ).toEqual({
      fields: ["featureGrants"],
      parts: ["featureGrants.0.featureAssetId", "featureGrants.2.featureAssetId", "featureGrants.3.featureAssetId"],
      forbidden: { "featureGrants.0.featureAssetId": "USES_CLASS_LEVEL", "featureGrants.2.featureAssetId": "RAISES_ABILITY_SCORE" },
      variants: [],
    });
  });

  it("leaves other failures to the general error text", () => {
    expect(refusalOf(refused(409, { reason: "other" }))).toBeNull();
    expect(refusalOf(new Error("boom"))).toBeNull();
    expect(refusalOf(refused(500, null))).toBeNull();
  });
});
