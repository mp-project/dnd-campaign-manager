import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const LOCATIONS_PERMISSIONS = {
  read: "locations.read",
  create: "locations.create",
  update: "locations.update",
  delete: "locations.delete",
  restore: "locations.restore",
  readUsages: "locations.readUsages",
} as const;

export const LOCATIONS_PERMISSION_KEYS = Object.values(LOCATIONS_PERMISSIONS);

export const locationsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: LOCATIONS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the places of a campaign; players only those shared with them, in the player view",
  },
  {
    key: LOCATIONS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Create places of the campaign",
  },
  {
    key: LOCATIONS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change places, move them in the hierarchy and reveal their secrets",
  },
  {
    key: LOCATIONS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive places; refused while active places lie inside",
  },
  {
    key: LOCATIONS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived places",
  },
  {
    key: LOCATIONS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a place is used; players only for places they read",
  },
];
