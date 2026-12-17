import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_OWNER_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const MEDIA_PERMISSIONS = {
  read: "media.read",
  upload: "media.upload",
  update: "media.update",
  delete: "media.delete",
  attach: "media.attach",
  campaignPicture: "media.campaignPicture",
} as const;

export const MEDIA_PERMISSION_KEYS = Object.values(MEDIA_PERMISSIONS);

/** Whether a user may do this in a campaign is decided by the campaign role in the use case. */
export const MEDIA_USER_PERMISSION_KEYS = MEDIA_PERMISSION_KEYS;

export const mediaPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: MEDIA_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read media; players only what is attached for them to assets they may see",
  },
  {
    key: MEDIA_PERMISSIONS.upload,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Upload files; players only for content they write (their characters), checked in the use case",
  },
  {
    key: MEDIA_PERMISSIONS.update,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Update assignments; players only on content they write, checked in the use case",
  },
  {
    key: MEDIA_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Delete unused files; checked per campaign, global files only for administrators",
  },
  {
    key: MEDIA_PERMISSIONS.attach,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Attach files to assets and detach them; players only their own uploads to content they write, checked in the use case",
  },
  {
    key: MEDIA_PERMISSIONS.campaignPicture,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    description: "Choose the campaign's picture (dashboard card, overview banner)",
  },
];
