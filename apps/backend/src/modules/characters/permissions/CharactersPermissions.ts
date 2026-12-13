import { ANY_CAMPAIGN_ROLE, CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const CHARACTERS_PERMISSIONS = {
  read: "characters.read",
  create: "characters.create",
  update: "characters.update",
  delete: "characters.delete",
  restore: "characters.restore",
  readUsages: "characters.readUsages",
  changeState: "characters.changeState",
  groupRest: "characters.groupRest",
  changeInventory: "characters.changeInventory",
  award: "characters.award",
} as const;

export const CHARACTERS_PERMISSION_KEYS = Object.values(CHARACTERS_PERMISSIONS);

/** Which character a member may change is decided by the campaign role and the character's player. */
export const charactersPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: CHARACTERS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the characters of a campaign; other players' characters only as the group's short view",
  },
  {
    key: CHARACTERS_PERMISSIONS.create,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Create characters; players their own, game master and editors for any player",
  },
  {
    key: CHARACTERS_PERMISSIONS.update,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Change characters; the player their own, game master and editors all",
  },
  {
    key: CHARACTERS_PERMISSIONS.delete,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Archive characters; the player their own, game master and editors all",
  },
  {
    key: CHARACTERS_PERMISSIONS.restore,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Restore archived characters; the player their own, game master and editors all",
  },
  {
    key: CHARACTERS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a character is used",
  },
  {
    key: CHARACTERS_PERMISSIONS.changeState,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Change a character's live state; game master and editors all, the player their own while the campaign allows it",
  },
  {
    key: CHARACTERS_PERMISSIONS.changeInventory,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Run a character's inventory; game master and editors all, the player their own while the campaign allows it",
  },
  {
    key: CHARACTERS_PERMISSIONS.groupRest,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Let the whole group take a short or long rest",
  },
  {
    key: CHARACTERS_PERMISSIONS.award,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Give characters experience points or release a level by milestone",
  },
];
