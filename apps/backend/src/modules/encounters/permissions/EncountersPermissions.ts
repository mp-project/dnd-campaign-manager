import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const ENCOUNTERS_PERMISSIONS = {
  read: "encounters.read",
  create: "encounters.create",
  update: "encounters.update",
  delete: "encounters.delete",
  restore: "encounters.restore",
  readUsages: "encounters.readUsages",
  changeState: "encounters.changeState",
} as const;

export const ENCOUNTERS_PERMISSION_KEYS = Object.values(ENCOUNTERS_PERMISSIONS);

export const encountersPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: ENCOUNTERS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the encounters of a campaign; players only those shared with them, in the player view",
  },
  {
    key: ENCOUNTERS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Create encounters of the campaign",
  },
  {
    key: ENCOUNTERS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change encounters",
  },
  {
    key: ENCOUNTERS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive encounters",
  },
  {
    key: ENCOUNTERS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived encounters",
  },
  {
    key: ENCOUNTERS_PERMISSIONS.changeState,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Move encounters to another state or resolve them, booking the group's reputation",
  },
  {
    key: ENCOUNTERS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where an encounter is used; players only for encounters they read",
  },
];
