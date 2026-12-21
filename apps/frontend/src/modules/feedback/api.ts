import { api, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type FeedbackReport = operations["createFeedbackReport"]["requestBody"]["content"]["application/json"];
export type FeedbackKind = FeedbackReport["kind"];

export function createFeedbackReport(report: FeedbackReport) {
  return unwrap(api.POST("/api/v1/me/feedback", { body: report }));
}

/** The route takes the bytes as they are, so the API document describes no body for it. */
export function uploadFeedbackScreenshot(reportId: string, picture: Blob) {
  return unwrap(
    api.PUT("/api/v1/me/feedback/{reportId}/screenshot", {
      params: { path: { reportId } },
      body: picture as never,
      bodySerializer: (body: unknown) => body as Blob,
      headers: { "Content-Type": "application/octet-stream" },
    }),
  );
}
