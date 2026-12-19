import { z } from "zod";

import { feedbackKinds } from "#src/modules/feedback/domain/entities/FeedbackReportsTable";

const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\r\n]*$/, "Must be a single line");

const FeedbackLogEntrySchema = z.strictObject({
  at: z.iso.datetime(),
  level: z.enum(["debug", "info", "warn", "error"]),
  message: z.string().max(2000),
});

export const FeedbackReportBaseSchema = z.strictObject({
  id: z.uuid(),
  kind: z.enum(feedbackKinds),
  message: z.string().trim().min(10).max(5000),
  campaignId: z.uuid().nullable(),
  page: singleLine(500).regex(/^\/[^?#]*$/, "Must be a path without query and fragment"),
  client: z.strictObject({
    release: singleLine(80),
    userAgent: singleLine(500),
    viewport: singleLine(40),
    language: singleLine(20),
  }),
  log: z.array(FeedbackLogEntrySchema).max(200).nullable(),
});
