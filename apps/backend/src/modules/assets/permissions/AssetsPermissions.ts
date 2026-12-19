import {
  ANY_CAMPAIGN_ROLE,
  type PermissionDefinition,
} from "#core/permissions/service";

export const ASSETS_PERMISSIONS = {
  read: "assets.read",
  readCatalog: "assets.readCatalog",
  updateLicense: "assets.updateLicense",
  updateLanguage: "assets.updateLanguage",
} as const;

export const ASSETS_PERMISSION_KEYS = Object.values(ASSETS_PERMISSIONS);

export const ASSETS_USER_PERMISSION_KEYS = [
  ASSETS_PERMISSIONS.read,
  ASSETS_PERMISSIONS.readCatalog,
  ASSETS_PERMISSIONS.updateLicense,
  ASSETS_PERMISSIONS.updateLanguage,
] as const;

export const assetsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: ASSETS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read asset metadata of own campaigns, shared assets or global definitions",
  },
  {
    key: ASSETS_PERMISSIONS.readCatalog,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read selectable asset catalogs",
  },
  {
    key: ASSETS_PERMISSIONS.updateLicense,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "State the licence of content the account may edit; checked per content",
  },
  {
    key: ASSETS_PERMISSIONS.updateLanguage,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "State the language of content the account may edit; checked per content",
  },
];
