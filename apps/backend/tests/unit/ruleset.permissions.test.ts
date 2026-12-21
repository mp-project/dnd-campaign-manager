import { rulesetPermissionDefinitions } from "#src/modules/ruleset/permissions/RulesetPermissions";

describe("ruleset permission definitions", () => {
  it("contains only the read permission (rulesets are written through the kernel)", () => {
    expect(rulesetPermissionDefinitions.map((item) => item.key)).toEqual(["rulesets.read"]);
  });

  it("does not use campaign-role metadata", () => {
    for (const definition of rulesetPermissionDefinitions) {
      expect("allowedCampaignRoles" in definition).toBe(false);
    }
  });
});
