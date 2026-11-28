import { ANY_CAMPAIGN_ROLE, type PermissionDefinition } from "#core/permissions/service";

export const NOTES_PERMISSIONS = {
  read: "notes.read",
  create: "notes.create",
  update: "notes.update",
  delete: "notes.delete",
  restore: "notes.restore",
  readUsages: "notes.readUsages",
} as const;

export const NOTES_PERMISSION_KEYS = Object.values(NOTES_PERMISSIONS);

/** Whether a user may do this in a campaign is decided by the campaign role in the use case. */
export const NOTES_USER_PERMISSION_KEYS = NOTES_PERMISSION_KEYS;

export const notesPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: NOTES_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read notes; players their own and the active notes opened to them",
  },
  {
    key: NOTES_PERMISSIONS.create,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Write notes; every member, players privately unless the game master lets them share",
  },
  {
    key: NOTES_PERMISSIONS.update,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Change notes; the author, game master and editors (not notes private to somebody else)",
  },
  {
    key: NOTES_PERMISSIONS.delete,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Archive notes; the author, game master and editors",
  },
  {
    key: NOTES_PERMISSIONS.restore,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Restore archived notes; the author, game master and editors",
  },
  {
    key: NOTES_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a note is used; players only for notes they read",
  },
];
