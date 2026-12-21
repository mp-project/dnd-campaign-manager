import { ANY_CAMPAIGN_ROLE, CAMPAIGN_EDITOR_ROLES, type PermissionDefinition } from "#core/permissions/service";

export const GAME_TABLE_PERMISSIONS = {
  read: "gameTable.read",
  run: "gameTable.run",
  readBoard: "gameTable.readBoard",
} as const;

export const GAME_TABLE_PERMISSION_KEYS = Object.values(GAME_TABLE_PERMISSIONS);

/** The game table shows the plot: players only see the board, with what was shown to them. */
export const gameTablePermissionDefinitions: readonly PermissionDefinition[] = [
  {
    key: GAME_TABLE_PERMISSIONS.read,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "See the game table of a campaign: the running session, the playthrough, who is where",
  },
  {
    key: GAME_TABLE_PERMISSIONS.run,
    campaignRoles: CAMPAIGN_EDITOR_ROLES,
    campaignRoleDenial: "notFound",
    description: "Run a session at the game table: start and pause it, change scenes, note outcomes, move characters",
  },
  {
    key: GAME_TABLE_PERMISSIONS.readBoard,
    campaignRoles: ANY_CAMPAIGN_ROLE,
    description: "See the players' board of a running session: what the game master shows",
  },
];
