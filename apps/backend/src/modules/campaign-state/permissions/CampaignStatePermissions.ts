import { CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const CAMPAIGN_STATE_PERMISSIONS = {
  read: "campaignState.read",
  change: "campaignState.change",
} as const;

export const CAMPAIGN_STATE_PERMISSION_KEYS = Object.values(CAMPAIGN_STATE_PERMISSIONS);

/** The state of the game is the game master's and the editors'; for players it doesn't exist (404). */
export const campaignStatePermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: CAMPAIGN_STATE_PERMISSIONS.read,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Read the story flags of a campaign",
  },
  {
    key: CAMPAIGN_STATE_PERMISSIONS.change,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Create, change, set, unset and delete the story flags of a campaign",
  },
];
