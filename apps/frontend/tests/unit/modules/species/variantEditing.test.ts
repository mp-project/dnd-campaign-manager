import { describe, expect, it } from "vitest";

import { blankSpeciesGrant } from "@/modules/species/speciesEditing";
import { blankVariantForm, checkVariant, variantChangesOf, variantCreateBodyOf, type VariantForm } from "@/modules/species/variantEditing";

const FEATURE = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const group = { code: "lineage", name: "Lineage", required: true, minimumSelections: 1, maximumSelections: 1, displayOrder: 0 };
const speciesGrant = { ...blankSpeciesGrant([]), key: "darkvision", featureAssetId: FEATURE };
const species = {
  variantGroups: [group],
  featureGrants: [{ key: "darkvision", featureAssetId: FEATURE, targetFeatureAssetId: null, operation: "GRANT", minimumCharacterLevel: 3, bindings: [], displayOrder: 0 }],
} as never;

function valid(): VariantForm {
  return { ...blankVariantForm("lineage"), name: "Drow" };
}

describe("checkVariant", () => {
  it("accepts a named variant of a group of its species, going with the species by default", () => {
    expect([...checkVariant(valid(), species).keys()]).toEqual([]);
    expect(valid().releasedToPlayers).toBe(true);
  });

  it("needs a name and a group of the species", () => {
    const issues = checkVariant({ ...valid(), name: " ", variantGroupCode: "gone" }, species);
    expect(issues.get("name")?.key).toBe("variantNameRequired");
    expect(issues.get("variantGroupCode")?.key).toBe("variantGroupRequired");
  });

  it("takes no grant key of the species or its other variants", () => {
    const form = { ...valid(), featureGrants: [{ ...blankSpeciesGrant([]), key: "darkvision", featureAssetId: OTHER }] };
    expect(checkVariant(form, species).get("featureGrants.0.featureAssetId")?.key).toBe("grantKeyTaken");

    const other = { ...valid(), featureGrants: [{ ...blankSpeciesGrant([]), key: "trance", featureAssetId: OTHER }] };
    expect(checkVariant(other, species, [{ variantGroupCode: "lineage", featureGrants: [{ key: "trance" }] }]).get("featureGrants.0.featureAssetId")?.key).toBe(
      "grantKeyTaken",
    );
  });

  it("upgrades features of the species or the variant, not before them", () => {
    const upgrade = { ...blankSpeciesGrant([speciesGrant]), featureAssetId: OTHER, operation: "UPGRADE" as const, targetFeatureAssetId: FEATURE };
    expect(checkVariant({ ...valid(), featureGrants: [{ ...upgrade, level: "3" }] }, species).size).toBe(0);
    expect(checkVariant({ ...valid(), featureGrants: [{ ...upgrade, level: "1" }] }, species).get("featureGrants.0.level")?.key).toBe("beforeTarget");

    const elsewhere = { ...upgrade, targetFeatureAssetId: "33333333-3333-4333-8333-333333333333" };
    expect(checkVariant({ ...valid(), featureGrants: [elsewhere] }, species).get("featureGrants.0.targetFeatureAssetId")?.key).toBe(
      "targetNotGrantedVariant",
    );
  });
});

describe("variant requests", () => {
  it("creates without empty values and changes only what differs", () => {
    expect(variantCreateBodyOf(valid())).toEqual({
      name: "Drow",
      status: "ACTIVE",
      releasedToPlayers: true,
      variantGroupCode: "lineage",
      featureGrants: [],
    });
    expect(variantChangesOf({ ...valid(), releasedToPlayers: false }, valid())).toEqual({ releasedToPlayers: false });
  });
});
