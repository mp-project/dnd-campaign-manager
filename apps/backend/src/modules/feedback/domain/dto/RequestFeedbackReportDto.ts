import { z } from "zod";

export const RequestFeedbackReportParamsSchema = z.strictObject({ reportId: z.uuid() });
