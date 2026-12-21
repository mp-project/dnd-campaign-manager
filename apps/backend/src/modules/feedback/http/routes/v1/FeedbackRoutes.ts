import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { SENSITIVE_ROUTE_RATE_LIMIT } from "#core/http/rateLimit";
import { CreateFeedbackReportSchema } from "#src/modules/feedback/domain/dto/CreateFeedbackReportDto";
import { RequestFeedbackReportParamsSchema } from "#src/modules/feedback/domain/dto/RequestFeedbackReportDto";
import { ResponseFeedbackReportSchema } from "#src/modules/feedback/domain/dto/ResponseFeedbackReportDto";
import type { CreateFeedbackReportController } from "#src/modules/feedback/http/controller/CreateFeedbackReportController";
import type { UploadFeedbackScreenshotController } from "#src/modules/feedback/http/controller/UploadFeedbackScreenshotController";
import { FEEDBACK_PERMISSIONS } from "#src/modules/feedback/permissions/FeedbackPermissions";

type FeedbackRouteControllers = {
  createFeedbackReportController: CreateFeedbackReportController;
  uploadFeedbackScreenshotController: UploadFeedbackScreenshotController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Feedback"];
/** Every report mails the team. */
const config = { permission: { key: FEEDBACK_PERMISSIONS.create }, rateLimit: SENSITIVE_ROUTE_RATE_LIMIT };
const SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;
const REPORT_MAX_BYTES = 2 * 1024 * 1024;

export function registerFeedbackRoutes(app: FastifyInstance, controllers: FeedbackRouteControllers): void {
  app.post(
    "/me/feedback",
    {
      config,
      bodyLimit: REPORT_MAX_BYTES,
      schema: {
        tags,
        operationId: "createFeedbackReport",
        description: "A bug report, feedback or a question to the Questaria team; a screenshot follows with the answer's id.",
        security,
        body: CreateFeedbackReportSchema,
        response: { 201: ResponseFeedbackReportSchema, ...errorResponses(400, 401, 403, 413, 429) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createFeedbackReportController.handle(request)),
  );

  app.put(
    "/me/feedback/:reportId/screenshot",
    {
      config,
      bodyLimit: SCREENSHOT_MAX_BYTES,
      schema: {
        tags,
        operationId: "uploadFeedbackScreenshot",
        description: "Body: the picture (WebP, JPEG or PNG, up to 5 MiB) as application/octet-stream, once, within 15 minutes of the report.",
        consumes: ["application/octet-stream"],
        security,
        params: RequestFeedbackReportParamsSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404, 409, 413, 429, 503) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.uploadFeedbackScreenshotController.handle(request)),
  );
}
