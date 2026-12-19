import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdateContentFilterSchema } from "#src/modules/campaign-settings/domain/dto/UpdateContentFilterDto";
import type { UpdateContentFilterUseCase } from "#src/modules/campaign-settings/useCase/UpdateContentFilterUseCase";

export class UpdateContentFilterController extends AbstractController {
  constructor(private readonly useCase: UpdateContentFilterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdateContentFilterSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
