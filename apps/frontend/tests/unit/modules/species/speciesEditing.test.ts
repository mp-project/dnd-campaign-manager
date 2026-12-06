import { describe, expect, it } from "vitest";

import { blankForm, blankSpeciesGrant, changesOf, checkSpecies, type SpeciesForm } from "@/modules/species/speciesEditing";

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
    expect(issues.get("featureGrants.0")?.key).toBe("duplicate");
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
