import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { UpdateTableRulesSchema } from "#src/modules/campaign-settings/domain/dto/UpdateTableRulesDto";
import type { UpdateTableRulesUseCase } from "#src/modules/campaign-settings/useCase/UpdateTableRulesUseCase";

export class UpdateTableRulesController extends AbstractController {
  constructor(private readonly useCase: UpdateTableRulesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignSettingsParamsSchema.parse(request.params);
      const changes = UpdateTableRulesSchema.parse(request.body);
      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, changes }));
    });
}
