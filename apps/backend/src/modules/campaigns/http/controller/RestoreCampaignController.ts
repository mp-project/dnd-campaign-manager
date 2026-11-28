import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignParamsSchema } from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import type { RestoreCampaignUseCase } from "#src/modules/campaigns/useCase/RestoreCampaignUseCase";

export class RestoreCampaignController extends AbstractController {
  constructor(private readonly restoreCampaignUseCase: RestoreCampaignUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignParamsSchema.parse(request.params);

      await this.restoreCampaignUseCase.execute(request.requestContext, { campaignId: params.campaignId });
      return this.noContent();
    });
}
