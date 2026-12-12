/**
 * Asks before unsaved input goes: leaving the route (an editor drawer closing, another tab of a
 * settings page, browser back), another note in the same view (`onBeforeRouteUpdate`), and closing
 * or reloading the browser tab (the browser's own question). `UnsavedChangesDialog` shows the
 * question for the first two; "leave" goes on to where the user wanted to go. Inside a page with
 * tabs (`provideUnsavedMarks`) the tab of this section is marked while the input is unsaved.
 */
import { onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate, type RouteLocationNormalized, useRouter } from "vue-router";

import { reportUnsaved } from "./unsavedMarks";

export type LeaveGuard = {
  /** The question is open. */
  asking: { value: boolean };
  /** Stay and keep editing. */
  stay: () => void;
  /** Drop the input and go where the user wanted to go. */
  leave: () => Promise<void>;
  /** Runs `action` (closing an editor that isn't a route), asking first while input is unsaved. */
  confirm: (action: () => void) => void;
};

export type LeaveGuardOptions = {
  /** A move within the page that keeps the input (another act of the same canvas): no question. */
  keepsInput?: (to: RouteLocationNormalized, from: RouteLocationNormalized) => boolean;
};

export function useLeaveGuard(unsaved: () => boolean, options: LeaveGuardOptions = {}): LeaveGuard {
  const router = useRouter();
  const asking = ref(false);
  reportUnsaved(() => (unsaved() ? "unsaved" : null));
  let pending: string | null = null;
  let pendingAction: (() => void) | null = null;
  let allowed = false;

  function guard(to: RouteLocationNormalized, from: RouteLocationNormalized): boolean {
    if (allowed || to.fullPath === from.fullPath || !unsaved() || options.keepsInput?.(to, from)) return true;
    pending = to.fullPath;
    asking.value = true;
    return false;
  }
  onBeforeRouteLeave(guard);
  onBeforeRouteUpdate(guard);

  function onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!unsaved()) return;
    // Browsers show their own question; the text can't be chosen.
    event.preventDefault();
  }
  onMounted(() => window.addEventListener("beforeunload", onBeforeUnload));
  onBeforeUnmount(() => window.removeEventListener("beforeunload", onBeforeUnload));

  function stay(): void {
    asking.value = false;
    pending = null;
    pendingAction = null;
  }

  function confirm(action: () => void): void {
    if (!unsaved()) {
      action();
      return;
    }
    pending = null;
    pendingAction = action;
    asking.value = true;
  }

  async function leave(): Promise<void> {
    const target = pending;
    const action = pendingAction;
    asking.value = false;
    pending = null;
    pendingAction = null;
    if (action) {
      action();
      return;
    }
    if (!target) return;
    allowed = true;
    try {
      await router.push(target);
    } finally {
      // Still here (an update within the same view): ask again next time.
      allowed = false;
    }
  }

  return { asking, stay, leave, confirm };
}
