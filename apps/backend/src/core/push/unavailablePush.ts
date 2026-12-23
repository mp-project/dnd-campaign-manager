import { ServiceUnavailableError } from "#core/error/http/index";
import type { PushPort } from "#core/push/port";

/** Push without settings: nothing is sent, and devices can't link (503 `pushNotConfigured`). */
export function createUnavailablePushPort(): PushPort {
  return {
    enabled: false,
    async send() {},
    async deleteUser() {},
    tokenFor() {
      throw new ServiceUnavailableError("Push notifications are not configured", {
        reason: "pushNotConfigured",
      });
    },
  };
}
