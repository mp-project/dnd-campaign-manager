import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdateGameTableSettingsSchema } from "#src/modules/campaign-settings/domain/dto/UpdateGameTableSettingsDto";
import type { UpdateGameTableSettingsUseCase } from "#src/modules/campaign-settings/useCase/UpdateGameTableSettingsUseCase";

export class UpdateGameTableSettingsController extends AbstractController {
  constructor(private readonly useCase: UpdateGameTableSettingsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdateGameTableSettingsSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
