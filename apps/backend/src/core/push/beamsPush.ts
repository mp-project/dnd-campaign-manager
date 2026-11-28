import PushNotifications from "@pusher/push-notifications-server";

import type { PushPort } from "#core/push/port";

/** How long a push waits for its device to come online (Beams' default would be four weeks). */
const TIME_TO_LIVE_SECONDS = 2 * 24 * 60 * 60;

/** Web push through Pusher Beams "Authenticated Users": devices are linked to account ids. */
export function createBeamsPushPort(config: { instanceId: string; secretKey: string }): PushPort {
  const beams = new PushNotifications({
    instanceId: config.instanceId,
    secretKey: config.secretKey,
  });

  return {
    enabled: true,
    async send(userId, message) {
      await beams.publishToUsers([userId], {
        web: {
          time_to_live: TIME_TO_LIVE_SECONDS,
          notification: {
            title: message.title,
            body: message.body,
            deep_link: message.deepLink,
            hide_notification_if_site_has_focus: true,
          },
        },
      });
    },
    tokenFor(userId) {
      return beams.generateToken(userId).token;
    },
  };
}
