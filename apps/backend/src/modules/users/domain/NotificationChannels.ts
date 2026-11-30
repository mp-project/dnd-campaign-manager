import { z } from "zod";

/**
 * On which channels an account wants to hear about each kind of notification, besides the letter
 * in the app (which always comes). Only kinds that have a source today; more come with their
 * modules (sessions, system messages, marketplace).
 */
export const NOTIFICATION_PREFERENCE_KINDS = ["campaignInvitation", "campaignDeleted"] as const;

export type NotificationPreferenceKind = (typeof NOTIFICATION_PREFERENCE_KINDS)[number];

const ChannelsSchema = z.strictObject({
  /** A mail to the account's address. */
  email: z.boolean(),
  /** A push message to the account's linked devices. */
  push: z.boolean(),
});

export const NotificationChannelsSchema = z.strictObject({
  campaignInvitation: ChannelsSchema,
  /** A campaign the account belonged to was deleted for good. */
  campaignDeleted: ChannelsSchema,
});

export type NotificationChannels = z.infer<typeof NotificationChannelsSchema>;

/** Everything on until the account switches it off. */
const DEFAULT_CHANNELS = { email: true, push: true } as const;

/**
 * The stored choices with defaults for every kind and channel the account never chose (new kinds,
 * accounts from before the setting); unknown stored keys are dropped.
 */
export function notificationChannelsOf(stored: unknown): NotificationChannels {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};

  return Object.fromEntries(
    NOTIFICATION_PREFERENCE_KINDS.map((kind) => {
      const channels = source[kind];
      const value = typeof channels === "object" && channels !== null ? (channels as Record<string, unknown>) : {};

      return [
        kind,
        {
          email: typeof value.email === "boolean" ? value.email : DEFAULT_CHANNELS.email,
          push: typeof value.push === "boolean" ? value.push : DEFAULT_CHANNELS.push,
        },
      ];
    }),
  ) as NotificationChannels;
}
