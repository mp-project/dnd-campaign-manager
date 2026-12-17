import type { PermissionDefinition } from "#core/permissions/service";

export const OFFICIAL_PERMISSIONS = {
  manage: "official.manage",
} as const;

/** Administrators only: no user role holds them. */
export const OFFICIAL_PERMISSION_KEYS = Object.values(OFFICIAL_PERMISSIONS);

export const officialPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: OFFICIAL_PERMISSIONS.manage,
    description: "Keep the official content: rulesets, their workbenches and official versions (administrators)",
  },
];
