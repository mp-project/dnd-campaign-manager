// Pusher Beams web push for the signed-in account ("Authenticated Users"). The SDK
// (`@pusher/push-notifications-web`) is a chunk of its own, loaded only when a signed-in browser
// links its device or the person switches push on: public pages and visitors never contact Pusher.
// The service worker comes from public/service-worker.js (served at /service-worker.js). The
// backend sends to the account's id; this browser links its device to the account with a token
// from the API, so nobody else can subscribe to the account's messages.

import { api, unwrap } from "@/core/api/client";
import { reportError } from "@/core/log/reportError";

type BeamsClient = import("@pusher/push-notifications-web").Client;

/** Asks the API for a token of the signed-in account; Beams calls it while linking. */
const tokenProvider = {
  fetchToken: () => unwrap(api.GET("/api/v1/me/notifications/push-token")),
};

const instanceId = import.meta.env.VITE_PUSHER_BEAMS_INSTANCE_ID as string | undefined;

/** Whether push can work in this browser at all, without loading the SDK. */
function pushSupported(): boolean {
  // Beams is optional: without an instance id the app runs without push notifications.
  return (
    Boolean(instanceId) &&
    "serviceWorker" in navigator &&
    window.isSecureContext &&
    "Notification" in window
  );
}

let client: Promise<BeamsClient | null> | null = null;

/** The Beams client, loading the SDK on first use; null where push can't work. */
function beamsClient(): Promise<BeamsClient | null> {
  if (!instanceId || !pushSupported()) return Promise.resolve(null);

  client ??= import("@pusher/push-notifications-web").then(
    (sdk) => new sdk.Client({ instanceId }),
    (error: unknown) => {
      // A failed chunk load (offline, new deployment) leaves push off; the next try loads again.
      client = null;
      reportError(error, { source: "push" });
      return null;
    },
  );

  return client;
}

/** Set when the person switched push off for this browser, so signing in doesn't link it again. */
const OFF_HERE_KEY = "questaria.push.off";

function offHere(): boolean {
  try {
    return localStorage.getItem(OFF_HERE_KEY) === "1";
  } catch {
    // Storage blocked (private window): nobody could have switched it off here.
    return false;
  }
}

function rememberOffHere(off: boolean): void {
  try {
    if (off) localStorage.setItem(OFF_HERE_KEY, "1");
    else localStorage.removeItem(OFF_HERE_KEY);
  } catch {
    // Storage blocked: the choice lasts for this page only, which is all that browser allows.
  }
}

/**
 * Push on this browser: `unsupported` (no Beams or no service workers), `denied` (blocked in the
 * browser's settings), `off` (not allowed yet, or switched off here) or `on`.
 */
export type PushState = "unsupported" | "denied" | "off" | "on";

export function pushState(): PushState {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && !offHere() ? "on" : "off";
}

/**
 * Links this browser's device to the account, if the browser already allows notifications for the
 * site: never asks by itself, because browsers refuse prompts without a click (`enablePush` asks).
 * A device linked to another account (a shared browser) is cleared first.
 */
export async function linkPushDevice(userId: string): Promise<void> {
  if (!pushSupported() || Notification.permission !== "granted" || offHere()) return;

  const beams = await beamsClient();
  if (beams) await link(beams, userId);
}

/**
 * Asks the browser for permission (call from a click) and links the device. False when the person
 * or the browser said no.
 */
export async function enablePush(userId: string): Promise<boolean> {
  if (!pushSupported()) return false;

  rememberOffHere(false);
  // Asked before the SDK loads: browsers only show the prompt while the click is still fresh.
  if ((await Notification.requestPermission()) !== "granted") return false;

  const beams = await beamsClient();
  if (!beams) return false;

  await link(beams, userId);
  return Notification.permission === "granted";
}

/** Switches push off for this browser until the person allows it here again. */
export async function disablePush(): Promise<void> {
  rememberOffHere(true);
  await unlinkPushDevice();
}

/** Ends push on this device (signing out, or the person switched it off for this browser). */
export async function unlinkPushDevice(): Promise<void> {
  // Only a client this page started can be linked; never load the SDK just to find nothing.
  const beams = await client;
  if (!beams) return;

  try {
    await beams.stop();
  } catch (error) {
    // The device stays registered at Beams, but the backend only sends to linked accounts, and the
    // next sign-in clears a link to another account; worth a report, nothing to show.
    reportError(error, { source: "push" });
  }
}

async function link(beams: BeamsClient, userId: string): Promise<void> {
  try {
    await beams.start();
    const linked = await beams.getUserId();
    if (linked === userId) return;
    if (linked) await beams.clearAllState();
    await beams.setUserId(userId, tokenProvider);
  } catch (error) {
    // Push is optional; the app works without it, but a failed registration is worth a report.
    reportError(error, { source: "push" });
  }
}
