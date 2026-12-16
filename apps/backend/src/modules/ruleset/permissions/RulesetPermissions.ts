import type { PermissionDefinition } from "#core/permissions/service";

export const RULESET_PERMISSIONS = {
  read: "rulesets.read",
} as const;

export const RULESET_PERMISSION_KEYS = Object.values(RULESET_PERMISSIONS);

export const rulesetPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: RULESET_PERMISSIONS.read,
    description: "Read ruleset catalogs and progression tables",
  },
];
