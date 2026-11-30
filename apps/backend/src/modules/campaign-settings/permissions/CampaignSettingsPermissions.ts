import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_OWNER_ROLE,
  type PermissionDefinition,
} from "#core/permissions/service";

export const CAMPAIGN_SETTINGS_PERMISSIONS = {
  read: "campaignSettings.read",
  update: "campaignSettings.update",
} as const;

export const CAMPAIGN_SETTINGS_PERMISSION_KEYS = Object.values(CAMPAIGN_SETTINGS_PERMISSIONS);

export const campaignSettingsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: CAMPAIGN_SETTINGS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the campaign's settings every member may know (table rules)",
  },
  {
    key: CAMPAIGN_SETTINGS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    description: "Change the campaign's settings (game master)",
  },
];
