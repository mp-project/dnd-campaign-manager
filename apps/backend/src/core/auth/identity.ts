import type { SystemRole } from "#core/permissions/roles";

/** A session the identity provider confirmed. */
export type ExternalIdentity = {
  /** The provider's user id (Clerk: `user_…`). */
  externalUserId: string;
  /** The provider's session id (Clerk: `sess_…`). */
  sessionId: string;
  /** When the session token runs out; null for tokens without expiry (tests). */
  expiresAt: Date | null;
};

/** What the app copies from the identity provider into its own `users` row. */
export type ExternalUser = {
  externalUserId: string;
  /** Primary address; null when the account has none (the app then can't create a local user). */
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  /** The browser's language and time zone at sign-up; checked before they are stored. */
  locale: string | null;
  timezone: string | null;
};

/**
 * The identity provider (Clerk in production, a fake in tests). It confirms sessions and keeps
 * the provider's side of a lock in step with the app; it decides no rights.
 */
export type IdentityPort = {
  /**
   * Checks a session token (API requests: the bearer token; realtime: the handshake's token);
   * null when it is not valid. Throws `ServiceUnavailableError` when the check itself can't run
   * (provider's keys unreachable), so an outage isn't mistaken for signed-out users.
   */
  verifyToken(token: string): Promise<ExternalIdentity | null>;
  /** Loads the provider's account; null when it doesn't exist (any more). */
  loadUser(externalUserId: string): Promise<ExternalUser | null>;
  /** Locks the account at the provider and ends its sessions. */
  lockUser(externalUserId: string): Promise<void>;
  unlockUser(externalUserId: string): Promise<void>;
  /**
   * A one-time sign-in token for the account, valid `expiresInSeconds` (the admin website mails it
   * as a link when somebody can't sign in); the sign-in page accepts it as `__clerk_ticket`.
   */
  createSignInToken(externalUserId: string, expiresInSeconds: number): Promise<string>;
  /** Deletes the account at the provider (a deleted account); one already gone counts as done. */
  deleteUser(externalUserId: string): Promise<void>;
};

/** The local account behind a confirmed identity. */
export type ResolvedActor = {
  actorId: string;
  systemRole: SystemRole;
};

/**
 * Maps a confirmed identity to the local account, creating it on the first request. Returns null
 * when the account may not use the app (locked, disabled, deleted).
 */
export type AccountPort = {
  resolveActor(identity: ExternalIdentity): Promise<ResolvedActor | null>;
  /** Records a new session of the account (`session`: its short hash); test doubles may leave it out. */
  noteSignIn?(accountId: string, session: string): Promise<void>;
};
