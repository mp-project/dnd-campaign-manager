import { z } from "zod";

/**
 * On which channels an account wants to hear about each kind of notification, besides the letter
 * in the app (which always comes). Only kinds that have a source today; more come with their
 * modules (system messages).
 */
/** The channels each kind can use; a reputation tier change comes only as a push message. */
const CHANNELS_OF_KIND = {
  campaignInvitation: ["email", "push"],
  campaignDeleted: ["email", "push"],
  sessions: ["email", "push"],
  reputationTierChanged: ["push"],
  marketplace: ["email", "push"],
  adminMessages: ["push"],
} as const satisfies Record<string, readonly Channel[]>;

type Channel = "email" | "push";

export type NotificationPreferenceKind = keyof typeof CHANNELS_OF_KIND;

/** A mail to the account's address. */
const email = z.boolean();
/** A push message to the account's linked devices. */
const push = z.boolean();

export const NotificationChannelsSchema = z.strictObject({
  campaignInvitation: z.strictObject({ email, push }),
  /** A campaign the account belonged to was deleted for good. */
  campaignDeleted: z.strictObject({ email, push }),
  /** Invitations to sessions, changed dates or places and sessions called off. */
  sessions: z.strictObject({ email, push }),
  /** The group's reputation with something moved into another tier (game master of the campaign). */
  reputationTierChanged: z.strictObject({ push }),
  /** Decisions about the account's marketplace packages (approved, rejected, locked). */
  marketplace: z.strictObject({ email, push }),
  /**
   * Messages of the Questaria team (admin website). Only push here: the team decides per message
   * whether a mail is needed.
   */
  adminMessages: z.strictObject({ push }),
});

export type NotificationChannels = z.infer<typeof NotificationChannelsSchema>;

/** Everything on until the account switches it off. */
const DEFAULT_CHANNEL = true;

/**
 * The stored choices with defaults for every kind and channel the account never chose (new kinds,
 * accounts from before the setting); unknown stored keys are dropped.
 */
export function notificationChannelsOf(stored: unknown): NotificationChannels {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    Object.entries(CHANNELS_OF_KIND).map(([kind, channels]) => {
      const value = typeof source[kind] === "object" && source[kind] !== null ? (source[kind] as Record<string, unknown>) : {};

      return [
        kind,
        Object.fromEntries(
          channels.map((channel) => [channel, typeof value[channel] === "boolean" ? value[channel] : DEFAULT_CHANNEL]),
        ),
      ];
    }),
  ) as NotificationChannels;
}
