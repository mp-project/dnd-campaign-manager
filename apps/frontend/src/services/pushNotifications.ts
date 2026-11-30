// Pusher Beams web push for the signed-in account ("Authenticated Users"). The SDK comes from the
// CDN script tag in index.html, the service worker from public/service-worker.js (served at
// /service-worker.js). The backend sends to the account's id; this browser links its device to
// the account with a token from the API, so nobody else can subscribe to the account's messages.

import { api, unwrap } from "@/core/api/client";
import { logger } from "@/core/log/logger";
import { reportError } from "@/core/log/reportError";

interface BeamsClient {
  start(): Promise<BeamsClient>;
  stop(): Promise<void>;
  clearAllState(): Promise<void>;
  getUserId(): Promise<string | null>;
  setUserId(
    userId: string,
    tokenProvider: { fetchToken(userId: string): Promise<{ token: string }> },
  ): Promise<void>;
}

declare global {
  interface Window {
    PusherPushNotifications?: {
      Client: new (options: { instanceId: string }) => BeamsClient;
    };
  }
}

/** Asks the API for a token of the signed-in account; Beams calls it while linking. */
const tokenProvider = {
  fetchToken: () => unwrap(api.GET("/api/v1/me/notifications/push-token")),
};

let client: BeamsClient | null = null;

/** The Beams client when push can work in this browser at all; logs once why not. */
function beamsClient(): BeamsClient | null {
  if (client) return client;

  const instanceId = import.meta.env.VITE_PUSHER_BEAMS_INSTANCE_ID as string | undefined;
  const sdk = window.PusherPushNotifications;

  // Beams is optional: without an instance id the app runs without push notifications.
  if (!instanceId) {
    return null;
  }
  if (!sdk) {
    logger.warn("Pusher Beams: SDK script not loaded");
    return null;
  }
  if (!("serviceWorker" in navigator) || !window.isSecureContext || !("Notification" in window)) {
    logger.info("Pusher Beams: push needs service workers and notifications in a secure context");
    return null;
  }

  client = new sdk.Client({ instanceId });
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
  if (!beamsClient()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && !offHere() ? "on" : "off";
}

/**
 * Links this browser's device to the account, if the browser already allows notifications for the
 * site: never asks by itself, because browsers refuse prompts without a click (`enablePush` asks).
 * A device linked to another account (a shared browser) is cleared first.
 */
export async function linkPushDevice(userId: string): Promise<void> {
  const beams = beamsClient();
  if (!beams || Notification.permission !== "granted" || offHere()) return;

  await link(beams, userId);
}

/**
 * Asks the browser for permission (call from a click) and links the device. False when the person
 * or the browser said no.
 */
export async function enablePush(userId: string): Promise<boolean> {
  const beams = beamsClient();
  if (!beams) return false;

  rememberOffHere(false);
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
  const beams = client;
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
