import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdatePlayerRightsSchema } from "#src/modules/campaign-settings/domain/dto/UpdatePlayerRightsDto";
import type { UpdatePlayerRightsUseCase } from "#src/modules/campaign-settings/useCase/UpdatePlayerRightsUseCase";

export class UpdatePlayerRightsController extends AbstractController {
  constructor(private readonly useCase: UpdatePlayerRightsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdatePlayerRightsSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
