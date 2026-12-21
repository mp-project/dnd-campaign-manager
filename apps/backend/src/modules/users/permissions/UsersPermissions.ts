import type { PermissionDefinition } from "#core/permissions/service";

export const USERS_PERMISSIONS = {
  readSelf: "users.readSelf",
  updateSelf: "users.updateSelf",
} as const;

export const USERS_PERMISSION_KEYS = Object.values(USERS_PERMISSIONS);

export const USERS_SELF_SERVICE_PERMISSION_KEYS = [
  USERS_PERMISSIONS.readSelf,
  USERS_PERMISSIONS.updateSelf,
] as const;

export const usersPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: USERS_PERMISSIONS.readSelf,
    description: "Read own user profile",
  },
  {
    key: USERS_PERMISSIONS.updateSelf,
    description: "Update own user profile and settings",
  },
];
