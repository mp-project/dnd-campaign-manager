import type { RequestContext } from "#core/http/requestContext";
import type { CreateFeedbackReportDto } from "#src/modules/feedback/domain/dto/CreateFeedbackReportDto";
import type { ResponseFeedbackReportDto } from "#src/modules/feedback/domain/dto/ResponseFeedbackReportDto";
import type { FeedbackService } from "#src/modules/feedback/service/FeedbackService";

export class CreateFeedbackReportUseCase {
  constructor(private readonly service: FeedbackService) {}

  async execute(context: RequestContext, input: CreateFeedbackReportDto): Promise<ResponseFeedbackReportDto> {
    const report = await this.service.submit(this.service.actorIdOf(context), input);

    return { id: report.id };
  }
}
