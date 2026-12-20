import { ANY_CAMPAIGN_ROLE, type PermissionDefinition } from "#core/permissions/service";

export const CONTENT_FRAME_PERMISSIONS = { read: "contentFrame.read" } as const;

export const CONTENT_FRAME_PERMISSION_KEYS = Object.values(CONTENT_FRAME_PERMISSIONS);

export const contentFramePermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: CONTENT_FRAME_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read what surrounds readable content: name, licence, origin, cover and where it appears",
  },
];
