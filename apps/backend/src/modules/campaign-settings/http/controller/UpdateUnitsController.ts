import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdateUnitsSchema } from "#src/modules/campaign-settings/domain/dto/UpdateUnitsDto";
import type { UpdateUnitsUseCase } from "#src/modules/campaign-settings/useCase/UpdateUnitsUseCase";

export class UpdateUnitsController extends AbstractController {
  constructor(private readonly useCase: UpdateUnitsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdateUnitsSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
