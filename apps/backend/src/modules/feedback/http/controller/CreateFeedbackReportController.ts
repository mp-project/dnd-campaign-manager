import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateFeedbackReportSchema } from "#src/modules/feedback/domain/dto/CreateFeedbackReportDto";
import type { CreateFeedbackReportUseCase } from "#src/modules/feedback/useCase/CreateFeedbackReportUseCase";

export class CreateFeedbackReportController extends AbstractController {
  constructor(private readonly useCase: CreateFeedbackReportUseCase) {
    super();
  }

  handle = async (request: { body: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.created(await this.useCase.execute(request.requestContext, CreateFeedbackReportSchema.parse(request.body))),
    );
}
