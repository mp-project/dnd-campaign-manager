/**
 * Messages of the realtime channel (Socket.IO) between the gateway and the browser. The server
 * sends references, never content: a client that gets `invalidate` loads again through the API,
 * which decides what it may see.
 *
 * The backend can't import this package in its build, so it mirrors these types in
 * `#core/realtime/messages`; a backend test fails when the two drift apart.
 */

/** Path of the Socket.IO endpoint, below the API's origin. */
export const REALTIME_PATH = "/realtime/socket.io";

/** What changed, named by the data the client holds, not by the server's tables. */
export type RealtimeResource =
  /** The own account (role, profile). */
  | "account"
  /** A campaign itself and the viewer's role in it; also sent when the viewer's membership changes. */
  | "campaign"
  /** The member list of a campaign (game master and editors). */
  | "campaign-memberships"
  /** The settings of a campaign every member reads (table rules). */
  | "campaign-settings"
  /** The state of a campaign's game: its story flags (game master and editors only). */
  | "campaign-state"
  /** The content shares of a campaign. */
  | "content-shares"
  /** Pictures and files attached to a campaign's content, and when a file is ready to show (scanned, smaller copies made). */
  | "media"
  /** The translations of a campaign's content (without ids: translated names show in every list). */
  | "content-translations"
  /** The campaign's classes and their subclasses (without ids: what a player sees depends on releases). */
  | "classes"
  /** The campaign's backgrounds (without ids: what a player sees depends on releases). */
  | "backgrounds"
  /** The campaign's species and their variants (without ids: what a player sees depends on releases). */
  | "species"
  /** The campaign's items (without ids: what a player sees depends on releases). */
  | "items"
  /** The campaign's feats (without ids: what a player sees depends on releases). */
  | "feats"
  /** The campaign's features (without ids: what a player sees depends on what reveals them). */
  | "features"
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
  /** What the players' board of a running session shows (without ids: read again by each member). */
  | "board"
  /** The chronicle of a campaign (without ids: what a player reads depends on what is shown to them). */
  | "chronicle"
  /** The group's reputation in a campaign (game master and editors only). */
  | "reputation"
  | "locations"
  /** The notes of a campaign (without ids: who may read a note differs per member). */
  | "notes"
  /** The persons of a campaign (without ids: what a player reads depends on shares). */
  | "npcs"
  /** The characters of a campaign (without ids: members read others' characters only as the group view). */
  | "characters"
  /** The campaign's spells and spell lists (without ids: what a player sees depends on releases). */
  | "spells"
  /** The exports of a campaign and how far they got (game master and editors only). */
  | "exports"
  /** The imports of a campaign: checked, how far the writing got, done (game master and editors only); to the account, its imports of whole campaigns. */
  | "imports"
  /** The account's own marketplace packages: a version built, decided, locked (to the account only). */
  | "marketplace"
  /** The own letters (new, read, archived, deleted); sent to the account only. */
  | "notifications";

export type InvalidateMessage = {
  resource: RealtimeResource;
  campaignId: string | null;
  /** The changed ids when the sender knows them; absent means "anything of this resource". */
  ids?: string[];
};

/** Sent after connecting and after every `auth:refresh`: when the session token runs out. */
export type RealtimeSession = {
  /** Null when the token has no expiry (tests); else refresh before it ends. */
  expiresInSeconds: number | null;
};

export type CampaignJoinResult =
  | { ok: true }
  /** `notFound`: no campaign, or not one the account belongs to (like the API's 404). */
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

/** What the browser sends in the handshake (`auth` option of the client). */
export type RealtimeHandshakeAuth = { token: string };
