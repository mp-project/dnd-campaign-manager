import type { PermissionDefinition } from "#core/permissions/service";

export const ACCOUNT_DELETION_PERMISSIONS = {
  requestOwn: "accountDeletion.requestOwn",
} as const;

export const ACCOUNT_DELETION_PERMISSION_KEYS = Object.values(ACCOUNT_DELETION_PERMISSIONS);

export const accountDeletionPermissionDefinitions: readonly PermissionDefinition[] = [
  { key: ACCOUNT_DELETION_PERMISSIONS.requestOwn, description: "Delete the own account" },
];
