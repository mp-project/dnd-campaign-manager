import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_OWNER_ROLE,
  type PermissionDefinition,
} from "#core/permissions/service";

export const CAMPAIGNS_PERMISSIONS = {
  create: "campaigns.create",
  read: "campaigns.read",
  update: "campaigns.update",
  archive: "campaigns.archive",
  purge: "campaigns.purge",
  advanceTime: "campaigns.advanceTime",
  correctTime: "campaigns.correctTime",
  chooseWritable: "campaigns.chooseWritable",
  library: "campaigns.library",
} as const;

export const CAMPAIGNS_PERMISSION_KEYS = Object.values(CAMPAIGNS_PERMISSIONS);

export const CAMPAIGNS_USER_PERMISSION_KEYS = [
  CAMPAIGNS_PERMISSIONS.create,
  CAMPAIGNS_PERMISSIONS.read,
  CAMPAIGNS_PERMISSIONS.update,
  CAMPAIGNS_PERMISSIONS.archive,
  CAMPAIGNS_PERMISSIONS.purge,
  CAMPAIGNS_PERMISSIONS.advanceTime,
  CAMPAIGNS_PERMISSIONS.correctTime,
  CAMPAIGNS_PERMISSIONS.chooseWritable,
  CAMPAIGNS_PERMISSIONS.library,
] as const;

export const campaignsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: CAMPAIGNS_PERMISSIONS.create,
    description: "Create own campaigns",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read campaigns with membership or ownership",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    campaignRoleDenial: "notFound",
    description: "Update campaigns in own scope",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.archive,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    campaignRoleDenial: "notFound",
    description: "Archive campaigns in own scope",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.purge,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    campaignRoleDenial: "notFound",
    description: "Delete own campaigns for good, with everything in them",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.advanceTime,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    campaignRoleDenial: "notFound",
    description: "Advance campaign time in own scope",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.correctTime,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    campaignRoleDenial: "notFound",
    description: "Correct campaign time with explicit reason",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.chooseWritable,
    description: "See and choose which own campaigns stay writable over the plan's limit",
  },
  {
    key: CAMPAIGNS_PERMISSIONS.library,
    description: "Open the own library, the container of own content outside campaigns",
  },
];
