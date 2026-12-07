import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const NPCS_PERMISSIONS = {
  read: "npcs.read",
  create: "npcs.create",
  update: "npcs.update",
  delete: "npcs.delete",
  restore: "npcs.restore",
  readUsages: "npcs.readUsages",
} as const;

export const NPCS_PERMISSION_KEYS = Object.values(NPCS_PERMISSIONS);

export const npcsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: NPCS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the persons of a campaign; players only those shared with them, in the player view",
  },
  {
    key: NPCS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Create persons of the campaign",
  },
  {
    key: NPCS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change persons and reveal their secrets",
  },
  {
    key: NPCS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive persons",
  },
  {
    key: NPCS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived persons",
  },
  {
    key: NPCS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a person is used; players only for persons they read",
  },
];
