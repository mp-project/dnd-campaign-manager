import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const QUESTS_PERMISSIONS = {
  read: "quests.read",
  create: "quests.create",
  update: "quests.update",
  delete: "quests.delete",
  restore: "quests.restore",
  readUsages: "quests.readUsages",
  changeState: "quests.changeState",
} as const;

export const QUESTS_PERMISSION_KEYS = Object.values(QUESTS_PERMISSIONS);

export const questsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: QUESTS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the quests of a campaign; players only those shared with them, in the player view",
  },
  {
    key: QUESTS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Create quests of the campaign",
  },
  {
    key: QUESTS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change quests",
  },
  {
    key: QUESTS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive quests",
  },
  {
    key: QUESTS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived quests",
  },
  {
    key: QUESTS_PERMISSIONS.changeState,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Move quests to another state or run them again, booking the group's reputation",
  },
  {
    key: QUESTS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a quest is used; players only for quests they read",
  },
];
