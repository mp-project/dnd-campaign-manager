import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOwnCampaignImportParamsSchema } from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import type { ResumeOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/ResumeOwnCampaignImportUseCase";

export class ResumeOwnCampaignImportController extends AbstractController {
  constructor(private readonly useCase: ResumeOwnCampaignImportUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestOwnCampaignImportParamsSchema.parse(request.params);

      return this.accepted(await this.useCase.execute(request.requestContext, params));
    });
}
