import {
  ANY_CAMPAIGN_ROLE,
  CAMPAIGN_EDITOR_ROLES,
  type PermissionDefinition,
} from "#core/permissions/service";

export const SESSIONS_PERMISSIONS = {
  read: "sessions.read",
  create: "sessions.create",
  update: "sessions.update",
  delete: "sessions.delete",
  restore: "sessions.restore",
  readUsages: "sessions.readUsages",
  invite: "sessions.invite",
  close: "sessions.close",
  respond: "sessions.respond",
} as const;

export const SESSIONS_PERMISSION_KEYS = Object.values(SESSIONS_PERMISSIONS);

export const sessionsPermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: SESSIONS_PERMISSIONS.read,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Read the sessions of a campaign; players only those they are invited to, in the player view",
  },
  {
    key: SESSIONS_PERMISSIONS.create,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Plan sessions of the campaign",
  },
  {
    key: SESSIONS_PERMISSIONS.update,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Change planned sessions",
  },
  {
    key: SESSIONS_PERMISSIONS.delete,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Archive sessions",
  },
  {
    key: SESSIONS_PERMISSIONS.restore,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Restore archived sessions",
  },
  {
    key: SESSIONS_PERMISSIONS.invite,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Invite the participants of a session or call it off, which tells them",
  },
  {
    key: SESSIONS_PERMISSIONS.close,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    description: "Close a played session with who came, recap and protocol, and share the protocol",
  },
  {
    key: SESSIONS_PERMISSIONS.respond,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "Answer an invitation to a session one is invited to",
  },
  {
    key: SESSIONS_PERMISSIONS.readUsages,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See where a session is used; players only for sessions they read",
  },
];
