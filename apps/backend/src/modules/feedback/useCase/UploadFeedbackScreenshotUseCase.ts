import type { RequestContext } from "#core/http/requestContext";
import type { FeedbackService } from "#src/modules/feedback/service/FeedbackService";

export class UploadFeedbackScreenshotUseCase {
  constructor(private readonly service: FeedbackService) {}

  async execute(context: RequestContext, reportId: string, bytes: Buffer): Promise<void> {
    await this.service.addScreenshot(this.service.actorIdOf(context), reportId, bytes);
  }
}
