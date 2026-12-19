import type { z } from "zod";

import { FeedbackReportBaseSchema } from "#src/modules/feedback/domain/dto/BaseFeedbackReportDto";

/** A report; the screenshot follows as a request of its own, so a failing picture never loses the text. */
export const CreateFeedbackReportSchema = FeedbackReportBaseSchema.omit({ id: true });

export type CreateFeedbackReportDto = z.infer<typeof CreateFeedbackReportSchema>;
