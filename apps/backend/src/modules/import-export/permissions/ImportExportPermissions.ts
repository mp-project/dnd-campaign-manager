import { ANY_CAMPAIGN_ROLE, CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const IMPORT_EXPORT_PERMISSIONS = {
  export: "importExport.export",
  import: "importExport.import",
  importCampaign: "importExport.importCampaign",
  origins: "importExport.origins",
} as const;

export const IMPORT_EXPORT_PERMISSION_KEYS = Object.values(IMPORT_EXPORT_PERMISSIONS);

/** Exports hold everything of a campaign, game master notes included: for players they don't exist (404). */
export const importExportPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: IMPORT_EXPORT_PERMISSIONS.export,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Export a campaign as a ZIP file and download its exports",
  },
  {
    key: IMPORT_EXPORT_PERMISSIONS.import,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Import content into a campaign from an export or a filled-in template",
  },
  {
    key: IMPORT_EXPORT_PERMISSIONS.origins,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where content of the campaign came from (official or marketplace package)",
  },
  {
    key: IMPORT_EXPORT_PERMISSIONS.importCampaign,
    description: "Create an own campaign from the export of a campaign",
  },
];
