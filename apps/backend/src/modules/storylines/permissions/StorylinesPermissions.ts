import { CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const STORYLINES_PERMISSIONS = {
  read: "storylines.read",
  create: "storylines.create",
  update: "storylines.update",
  delete: "storylines.delete",
  restore: "storylines.restore",
  purgeSection: "storylines.purgeSection",
  readUsages: "storylines.readUsages",
} as const;

export const STORYLINES_PERMISSION_KEYS = Object.values(STORYLINES_PERMISSIONS);

/** Storylines and their scenes are the game master's planning: players don't learn they exist. */
export const storylinesPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: STORYLINES_PERMISSIONS.read,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Read the storylines of a campaign and their scenes",
  },
  {
    key: STORYLINES_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Create storylines and scenes of the campaign",
  },
  {
    key: STORYLINES_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Change storylines and scenes, their acts and connections",
  },
  {
    key: STORYLINES_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Archive storylines (with their scenes) and single scenes",
  },
  {
    key: STORYLINES_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Restore archived storylines and scenes",
  },
  {
    key: STORYLINES_PERMISSIONS.purgeSection,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Delete a scene for good while nothing uses, links or connects it",
  },
  {
    key: STORYLINES_PERMISSIONS.readUsages,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "See where a storyline or scene is used",
  },
];
