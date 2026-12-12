import { CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const AUDIO_PERMISSIONS = {
  read: "audio.read",
  create: "audio.create",
  update: "audio.update",
  delete: "audio.delete",
  restore: "audio.restore",
  readUsages: "audio.readUsages",
} as const;

export const AUDIO_PERMISSION_KEYS = Object.values(AUDIO_PERMISSIONS);

/** Music and sounds play on the game master's device: players don't learn they exist (yet). */
export const audioPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: AUDIO_PERMISSIONS.read,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Read the playlists and sounds of a campaign",
  },
  {
    key: AUDIO_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Create playlists and sounds of the campaign",
  },
  {
    key: AUDIO_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Change playlists and sounds",
  },
  {
    key: AUDIO_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Archive playlists and sounds",
  },
  {
    key: AUDIO_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Restore archived playlists and sounds",
  },
  {
    key: AUDIO_PERMISSIONS.readUsages,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "See where a playlist or sound is used",
  },
];
