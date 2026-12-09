import { CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const REPUTATION_PERMISSIONS = {
  read: "reputation.read",
  change: "reputation.change",
} as const;

export const REPUTATION_PERMISSION_KEYS = Object.values(REPUTATION_PERMISSIONS);

/** Only the game master and editors know the group's reputation; for players it doesn't exist (404). */
export const reputationPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: REPUTATION_PERMISSIONS.read,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Read the group's reputation accounts and their changes",
  },
  {
    key: REPUTATION_PERMISSIONS.change,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Open reputation accounts, change the reputation by hand and take changes back",
  },
];
