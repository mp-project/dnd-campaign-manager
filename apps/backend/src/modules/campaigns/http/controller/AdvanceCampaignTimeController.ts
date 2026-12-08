import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { AdvanceCampaignTimeSchema } from "#src/modules/campaigns/domain/dto/AdvanceCampaignTimeDto";
import { RequestCampaignParamsSchema } from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import { AdvanceCampaignTimeUseCase } from "#src/modules/campaigns/useCase/AdvanceCampaignTimeUseCase";

export class AdvanceCampaignTimeController extends AbstractController {
  constructor(private readonly advanceCampaignTimeUseCase: AdvanceCampaignTimeUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    body: unknown;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestCampaignParamsSchema.parse(request.params);
      const body = AdvanceCampaignTimeSchema.parse(request.body);

      return this.ok(await this.advanceCampaignTimeUseCase.execute(request.requestContext, {
        campaignId: params.campaignId,
        command: body,
      }));
    });
}
