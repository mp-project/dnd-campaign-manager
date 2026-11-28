import type { AppEnv } from "#core/env";
import { createBeamsPushPort } from "#core/push/beamsPush";
import type { PushPort } from "#core/push/port";
import { createUnavailablePushPort } from "#core/push/unavailablePush";

export function createPushPortFromEnv(env: AppEnv): PushPort {
  if (!env.PUSHER_BEAMS_INSTANCE_ID || !env.PUSHER_BEAMS_SECRET_KEY) {
    return createUnavailablePushPort();
  }

  return createBeamsPushPort({
    instanceId: env.PUSHER_BEAMS_INSTANCE_ID,
    secretKey: env.PUSHER_BEAMS_SECRET_KEY,
  });
}
