import { hashKey, type QueryClient } from "@tanstack/vue-query";

import { type Me, meQuery } from "@/core/auth/session";
import { linkPushDevice, unlinkPushDevice } from "@/services/pushNotifications";

/**
 * Push follows the signed-in account: once its profile is loaded, this browser's device is linked
 * to it (only where the browser already allows notifications; asking needs a click); when the
 * profile goes (signing out, another session) the device is unlinked, so the next account on this
 * browser doesn't receive the last one's messages.
 */
export function watchPushDevice(queryClient: QueryClient): () => void {
  let linkedUserId: string | null = null;
  const hash = hashKey(meQuery.queryKey);

  return queryClient.getQueryCache().subscribe((event) => {
    if (event.query.queryHash !== hash) return;
    if (event.type === "removed") {
      if (linkedUserId) void unlinkPushDevice();
      linkedUserId = null;
      return;
    }
    if (event.type !== "updated") return;
    const userId = (event.query.state.data as Me | undefined)?.id;
    if (!userId || userId === linkedUserId) return;

    linkedUserId = userId;
    void linkPushDevice(userId);
  });
}
