import { CAMPAIGN_EDITOR_ROLES, CAMPAIGN_OWNER_ROLE, type PermissionDefinition } from "#core/permissions/service";

export const MARKETPLACE_PERMISSIONS = {
  read: "marketplace.read",
  manage: "marketplace.manage",
  report: "marketplace.report",
  publish: "marketplace.publish",
  adopt: "marketplace.adopt",
  adoptCampaign: "marketplace.adoptCampaign",
} as const;

export const MARKETPLACE_PERMISSION_KEYS = Object.values(MARKETPLACE_PERMISSIONS);

/** Everybody browses, reports and adopts; publishing is the game master's (from their campaign). */
export const marketplacePermissionDefinitions: readonly PermissionDefinition[] = [
  { key: MARKETPLACE_PERMISSIONS.read, description: "Browse the marketplace and see the own packages" },
  { key: MARKETPLACE_PERMISSIONS.manage, description: "Delete own marketplace packages and library entries" },
  { key: MARKETPLACE_PERMISSIONS.report, description: "Report a marketplace package" },
  {
    key: MARKETPLACE_PERMISSIONS.publish,
    campaignRoles: CAMPAIGN_OWNER_ROLE,
    description: "Publish content or the whole campaign as a marketplace package",
  },
  {
    key: MARKETPLACE_PERMISSIONS.adopt,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Adopt a content package of the marketplace into a campaign",
  },
  { key: MARKETPLACE_PERMISSIONS.adoptCampaign, description: "Adopt a campaign package of the marketplace as an own campaign" },
];
