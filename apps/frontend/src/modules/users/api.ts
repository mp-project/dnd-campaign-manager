import { api, type ApiData, unwrap } from "@/core/api/client";

/** Mail and push per kind of notification; the letter in the app always comes. */
export type NotificationChannels = ApiData<"getMe">["settings"]["notificationChannels"];

/** The own account: profile and settings. Sign-in, devices and sessions are Clerk's (`<UserProfile>`). */
export function updateProfile(body: { displayName: string }) {
  return unwrap(api.PATCH("/api/v1/me", { body }));
}

export function updateSettings(body: {
  locale?: string;
  timezone?: string;
  reducedMotion?: boolean;
  fontScale?: number;
  sidebarCollapsed?: boolean;
  /** Only the kinds named change. */
  notificationChannels?: Partial<NotificationChannels>;
}) {
  return unwrap(api.PATCH("/api/v1/me/settings", { body }));
}

/** Agrees to the terms of use in the version given (the current one; 409 `termsOutdated` otherwise). */
export function acceptTerms(version: string) {
  return unwrap(api.POST("/api/v1/me/terms-acceptance", { body: { version } }));
}

/** Notes that the account closed the test-phase note (only the first time counts). */
export function seeBetaNotice() {
  return unwrap(api.POST("/api/v1/me/beta-notice"));
}

/**
 * Deletes the own account: blocked at once, its content and campaigns go within the hour.
 * `confirmName` must be the current display name.
 */
export function requestAccountDeletion(confirmName: string) {
  return unwrap(api.POST("/api/v1/me/deletion", { body: { confirmName } }));
}
