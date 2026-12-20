/**
 * The messages of the realtime channel, mirrored from `packages/contracts/src/realtime.ts`: the
 * backend build can't import that package (TypeScript source outside `rootDir`), so the types are
 * repeated here and `tests/unit/realtime.contracts.test.ts` fails when the two drift apart.
 */

export const REALTIME_PATH = "/realtime/socket.io";

export type RealtimeResource =
  | "account"
  | "campaign"
  | "campaign-memberships"
  | "campaign-settings"
  /** The state of a campaign's game: its story flags (game master and editors only). */
  | "campaign-state"
  | "backgrounds"
  | "classes"
  | "content-shares"
  | "media"
  /** The translations of a campaign's content (without ids: translated names show in every list). */
  | "content-translations"
  | "feats"
  | "features"
  | "items"
  /** The places of a campaign (without ids: what a player reads depends on shares). */
  /** The factions of a campaign (without ids: what a player reads depends on shares). */
  | "factions"
  /** The monsters of a campaign (without ids: what a player reads depends on shares). */
  | "monsters"
  /** The playlists and sounds of a campaign, their tracks included (game masters and editors only, no ids). */
  | "audio"
  /** The quests of a campaign (without ids: what a player reads depends on shares). */
  | "quests"
  /** The encounters of a campaign (without ids: what a player reads depends on shares). */
  | "encounters"
  /** The storylines of a campaign and their scenes (game masters and editors only, no ids). */
  | "storylines"
  /** The sessions of a campaign and the answers to them (without ids: what a player reads depends on being invited). */
  | "sessions"
  /** The game table of a running session: scene, outcomes, who is where (game masters and editors only, no ids). */
  | "game-table"
  /** The chronicle of a campaign (without ids: what a player reads depends on what is shown to them). */
  | "board"
  | "chronicle"
  /** The group's reputation in a campaign (game master and editors only). */
  | "reputation"
  | "locations"
  | "notes"
  /** The persons of a campaign (without ids: what a player reads depends on shares). */
  | "npcs"
  /** The characters of a campaign (without ids: members read others' characters only as the group view). */
  | "characters"
  | "species"
  | "spells"
  /** The exports of a campaign and how far they got (game master and editors only). */
  | "exports"
  /** The imports of a campaign: checked, how far the writing got, done (game master and editors only). */
  | "imports"
  /** The account's own marketplace packages: a version built, decided, locked (to the account only). */
  | "marketplace"
  | "notifications";

export type InvalidateMessage = {
  resource: RealtimeResource;
  campaignId: string | null;
  ids?: string[];
};

export type RealtimeSession = {
  expiresInSeconds: number | null;
};

export type CampaignJoinResult =
  | { ok: true }
  | { ok: false; reason: "notFound" | "invalid" | "tooMany" };

export type AuthRefreshResult = { ok: true; session: RealtimeSession } | { ok: false };

export interface RealtimeServerToClientEvents {
  invalidate: (message: InvalidateMessage) => void;
  session: (session: RealtimeSession) => void;
}

export interface RealtimeClientToServerEvents {
  "campaign:join": (campaignId: string, ack: (result: CampaignJoinResult) => void) => void;
  "campaign:leave": (campaignId: string) => void;
  "auth:refresh": (token: string, ack: (result: AuthRefreshResult) => void) => void;
}

export type RealtimeHandshakeAuth = { token: string };
