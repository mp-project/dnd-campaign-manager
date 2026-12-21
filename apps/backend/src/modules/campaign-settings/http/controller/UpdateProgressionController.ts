import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdateProgressionSchema } from "#src/modules/campaign-settings/domain/dto/UpdateProgressionDto";
import type { UpdateProgressionUseCase } from "#src/modules/campaign-settings/useCase/UpdateProgressionUseCase";

export class UpdateProgressionController extends AbstractController {
  constructor(private readonly useCase: UpdateProgressionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdateProgressionSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
