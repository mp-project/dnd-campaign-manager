import { api, type ApiData, unwrap } from "@/core/api/client";

export type Letter = ApiData<"listMyNotifications">["data"][number];
export type LetterTab = "current" | "archive";

/** The own letters of one tab, newest first, one page from `cursor` on. */
export function listLetters(tab: LetterTab, cursor?: string) {
  return unwrap(
    api.GET("/api/v1/me/notifications", { params: { query: { tab, limit: 25, ...(cursor ? { cursor } : {}) } } }),
  );
}

export function countUnreadLetters() {
  return unwrap(api.GET("/api/v1/me/notifications/unread-count"));
}

export function readLetter(id: string) {
  return unwrap(api.POST("/api/v1/me/notifications/{notificationId}/read", { params: { path: { notificationId: id } } }));
}

/** Marks every unread letter that isn't archived read. */
export function readAllLetters() {
  return unwrap(api.POST("/api/v1/me/notifications/read"));
}

export function archiveLetter(id: string) {
  return unwrap(api.POST("/api/v1/me/notifications/{notificationId}/archive", { params: { path: { notificationId: id } } }));
}

export function restoreLetter(id: string) {
  return unwrap(api.POST("/api/v1/me/notifications/{notificationId}/restore", { params: { path: { notificationId: id } } }));
}

export function deleteLetter(id: string) {
  return unwrap(api.DELETE("/api/v1/me/notifications/{notificationId}", { params: { path: { notificationId: id } } }));
}
