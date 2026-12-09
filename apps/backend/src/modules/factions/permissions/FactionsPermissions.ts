import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const FACTIONS_PERMISSIONS = {
  read: "factions.read",
  create: "factions.create",
  update: "factions.update",
  delete: "factions.delete",
  restore: "factions.restore",
  readUsages: "factions.readUsages",
} as const;

export const FACTIONS_PERMISSION_KEYS = Object.values(FACTIONS_PERMISSIONS);

export const factionsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: FACTIONS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the factions of a campaign; players only those shared with them, in the player view",
  },
  {
    key: FACTIONS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Create factions of the campaign",
  },
  {
    key: FACTIONS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change factions and reveal their secrets",
  },
  {
    key: FACTIONS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive factions",
  },
  {
    key: FACTIONS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived factions",
  },
  {
    key: FACTIONS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a faction is used; players only for factions they read",
  },
];
