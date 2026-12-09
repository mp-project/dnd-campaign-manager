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
