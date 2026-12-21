import { ANY_CAMPAIGN_ROLE, CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const CHRONICLE_PERMISSIONS = {
  read: "chronicle.read",
  write: "chronicle.write",
} as const;

export const CHRONICLE_PERMISSION_KEYS = Object.values(CHRONICLE_PERMISSIONS);

export const chroniclePermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: CHRONICLE_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the chronicle of a campaign; players only the entries shown to them",
  },
  {
    key: CHRONICLE_PERMISSIONS.write,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Write, change and delete entries of a campaign's chronicle",
  },
];
