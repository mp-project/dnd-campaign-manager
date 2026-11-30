import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import type { GetCampaignSettingsUseCase } from "#src/modules/campaign-settings/useCase/GetCampaignSettingsUseCase";

export class GetCampaignSettingsController extends AbstractController {
  constructor(private readonly useCase: GetCampaignSettingsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      return this.ok(await this.useCase.execute(request.requestContext, campaignId));
    });
}
