import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdatePartySchema } from "#src/modules/campaign-settings/domain/dto/UpdatePartyDto";
import type { UpdatePartyUseCase } from "#src/modules/campaign-settings/useCase/UpdatePartyUseCase";

export class UpdatePartyController extends AbstractController {
  constructor(private readonly useCase: UpdatePartyUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdatePartySchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
