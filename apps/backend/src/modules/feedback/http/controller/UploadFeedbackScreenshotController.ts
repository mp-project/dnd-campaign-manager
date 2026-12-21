import { ValidationError } from "#core/error/http/index";
import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestFeedbackReportParamsSchema } from "#src/modules/feedback/domain/dto/RequestFeedbackReportDto";
import type { UploadFeedbackScreenshotUseCase } from "#src/modules/feedback/useCase/UploadFeedbackScreenshotUseCase";

export class UploadFeedbackScreenshotController extends AbstractController {
  constructor(private readonly useCase: UploadFeedbackScreenshotUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { reportId } = RequestFeedbackReportParamsSchema.parse(request.params);

      if (!Buffer.isBuffer(request.body)) throw new ValidationError("The body must be the bytes of a picture");
      await this.useCase.execute(request.requestContext, reportId, request.body);

      return this.noContent();
    });
}
