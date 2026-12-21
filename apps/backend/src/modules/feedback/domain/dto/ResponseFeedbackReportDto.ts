import type { z } from "zod";

import { FeedbackReportBaseSchema } from "#src/modules/feedback/domain/dto/BaseFeedbackReportDto";

/** Accounts send reports and never read them again here; the id takes the screenshot. */
export const ResponseFeedbackReportSchema = FeedbackReportBaseSchema.pick({ id: true });

export type ResponseFeedbackReportDto = z.infer<typeof ResponseFeedbackReportSchema>;
