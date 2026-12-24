import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { ResumeCampaignImportUseCase } from "#src/modules/import-export/useCase/ResumeCampaignImportUseCase";

export class ResumeCampaignImportController extends AbstractController {
  constructor(private readonly useCase: ResumeCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignImportParamsSchema.parse(request.params);

      return this.accepted(await this.useCase.execute(request.requestContext, params));
    });
}
