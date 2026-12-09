import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdateReputationSettingsSchema } from "#src/modules/campaign-settings/domain/dto/UpdateReputationSettingsDto";
import type { UpdateReputationSettingsUseCase } from "#src/modules/campaign-settings/useCase/UpdateReputationSettingsUseCase";

export class UpdateReputationSettingsController extends AbstractController {
  constructor(private readonly useCase: UpdateReputationSettingsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdateReputationSettingsSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
