import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { realtimeConnected, realtimeWasConnected } from "@/core/realtime/status";

/** A lost live connection is mentioned only after this long (short drops recover on their own). */
export const RECONNECT_NOTICE_MS = 5000;

/**
 * What the shells say about the connection: `offline` while the browser has no network, `reconnecting`
 * once the live channel that was connected has been away for `RECONNECT_NOTICE_MS`, else nothing.
 * Never connected (gateway not reachable at all, e.g. locally without it) says nothing.
 */
export function useConnectionNotice() {
  const online = ref(typeof navigator === "undefined" ? true : navigator.onLine);
  const lostLong = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const update = () => (online.value = navigator.onLine);
  onMounted(() => {
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
  });
  onBeforeUnmount(() => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
    if (timer) clearTimeout(timer);
  });

  watch(
    () => realtimeWasConnected.value && !realtimeConnected.value,
    (lost) => {
      if (timer) clearTimeout(timer);
      lostLong.value = false;
      if (lost) timer = setTimeout(() => (lostLong.value = true), RECONNECT_NOTICE_MS);
    },
    { immediate: true },
  );

  return computed<"offline" | "reconnecting" | null>(() => (!online.value ? "offline" : lostLong.value ? "reconnecting" : null));
}
