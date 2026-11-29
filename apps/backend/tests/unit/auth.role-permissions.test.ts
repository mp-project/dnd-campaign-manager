import {
  ALL_PERMISSIONS,
  APPLICATION_USER_PERMISSIONS,
} from "#src/modules/auth/permissions/permissions";
import { ROLE_PERMISSIONS } from "#src/modules/auth/permissions/roles";

describe("auth role permission assignments", () => {
  it("uses only known permissions in role assignments", () => {
    const knownPermissions = new Set(ALL_PERMISSIONS);

    for (const permissions of Object.values(ROLE_PERMISSIONS)) {
      for (const permission of permissions) {
        expect(knownPermissions.has(permission)).toBe(true);
      }
    }
  });

  it("keeps application-user permissions focused on self-service and read access", () => {
    expect(APPLICATION_USER_PERMISSIONS).toEqual(
      expect.arrayContaining([
        "users.readSelf",
        "users.updateSelf",
        "users.read",
        "rulesets.read",
        "campaigns.create",
        "campaigns.read",
      ]),
    );

    expect(APPLICATION_USER_PERMISSIONS).not.toEqual(
      expect.arrayContaining([
        "users.update",
        "users.delete",
        "rulesets.create",
        "rulesets.update",
        "rulesets.delete",
        "rulesets.validate",
        "campaigns.update",
        "campaigns.archive",
        "campaigns.advanceTime",
        "campaigns.correctTime",
      ]),
    );
  });

  it("gives administrators and maintainers every permission", () => {
    expect(new Set(ROLE_PERMISSIONS.ADMIN)).toEqual(new Set(ALL_PERMISSIONS));
    expect(new Set(ROLE_PERMISSIONS.SYSTEM_MAINTAINER)).toEqual(new Set(ALL_PERMISSIONS));
    expect(new Set(ROLE_PERMISSIONS.SYSTEM)).toEqual(new Set(ALL_PERMISSIONS));
  });
});
