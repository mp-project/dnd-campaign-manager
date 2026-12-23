/** A push message to all devices of one account (web push through Pusher Beams). */
export type PushMessage = {
  title: string;
  body: string;
  /** Absolute address the notification opens. */
  deepLink: string;
};

/**
 * Push messages to accounts. Beams knows devices only by account id ("Authenticated Users"): a
 * signed-in browser asks `tokenFor` to link its device to the account, and `send` reaches every
 * device linked to it. Without settings (`PUSHER_BEAMS_*`) push is off: `send` does nothing and
 * `tokenFor` answers 503.
 */
export type PushPort = {
  readonly enabled: boolean;
  /** Throws when Beams refused or wasn't reachable; callers decide whether that matters. */
  send(userId: string, message: PushMessage): Promise<void>;
  /** A Beams token for the account's own device (signed with the secret key, valid a day). */
  tokenFor(userId: string): string;
  /** Unlinks every device of a deleted account; throws when Beams refused or wasn't reachable. */
  deleteUser(userId: string): Promise<void>;
};
