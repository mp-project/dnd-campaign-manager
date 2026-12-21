import { usersPermissionDefinitions } from "#src/modules/users/permissions/UsersPermissions";
import { ROLE_PERMISSIONS } from "#src/modules/auth/permissions/roles";

describe("users permission definitions", () => {
  it("holds only the own profile; accounts are managed in the admin website", () => {
    expect(usersPermissionDefinitions.map((item) => item.key)).toEqual(["users.readSelf", "users.updateSelf"]);
    expect(ROLE_PERMISSIONS.USER).toEqual(expect.arrayContaining(["users.readSelf", "users.updateSelf"]));
  });
});
