import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const MONSTERS_PERMISSIONS = {
  read: "monsters.read",
  create: "monsters.create",
  update: "monsters.update",
  delete: "monsters.delete",
  restore: "monsters.restore",
  readUsages: "monsters.readUsages",
} as const;

export const MONSTERS_PERMISSION_KEYS = Object.values(MONSTERS_PERMISSIONS);

export const monstersPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: MONSTERS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the monsters of a campaign; players only those shared with them, as far as their knowledge level reveals them",
  },
  {
    key: MONSTERS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Create monsters of the campaign and copy them",
  },
  {
    key: MONSTERS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change monsters, their stat blocks and what players know of them",
  },
  {
    key: MONSTERS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive monsters",
  },
  {
    key: MONSTERS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived monsters",
  },
  {
    key: MONSTERS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a monster is used; players only for monsters they read",
  },
];
