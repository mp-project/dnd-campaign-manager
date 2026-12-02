import {
  SYSTEM_ROLE,
  type SystemRole,
} from "#src/modules/auth/permissions/systemRoles";
import {
  ALL_PERMISSIONS,
  APPLICATION_USER_PERMISSIONS,
  type Permission,
} from "#src/modules/auth/permissions/permissions";

type Roles = SystemRole;

const ROLES: Record<Roles, readonly Permission[]> = {
  [SYSTEM_ROLE.SYSTEM]: [...ALL_PERMISSIONS],
  [SYSTEM_ROLE.SYSTEM_MAINTAINER]: [...ALL_PERMISSIONS],
  // Changing system roles is guarded in UsersService (assertActorCanManageTarget), not by a key.
  [SYSTEM_ROLE.ADMIN]: [...ALL_PERMISSIONS],
  [SYSTEM_ROLE.USER]: [...APPLICATION_USER_PERMISSIONS],
};

export const ROLE_PERMISSIONS: Record<SystemRole, readonly Permission[]> = ROLES;
