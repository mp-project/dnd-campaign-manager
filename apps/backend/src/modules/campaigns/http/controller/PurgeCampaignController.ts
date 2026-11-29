import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { PurgeCampaignSchema } from "#src/modules/campaigns/domain/dto/PurgeCampaignDto";
import { RequestCampaignParamsSchema } from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import type { PurgeCampaignUseCase } from "#src/modules/campaigns/useCase/PurgeCampaignUseCase";

export class PurgeCampaignController extends AbstractController {
  constructor(private readonly purgeCampaignUseCase: PurgeCampaignUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignParamsSchema.parse(request.params);
      const body = PurgeCampaignSchema.parse(request.body);

      await this.purgeCampaignUseCase.execute(request.requestContext, {
        campaignId: params.campaignId,
        ...body,
      });
      return this.noContent();
    });
}
