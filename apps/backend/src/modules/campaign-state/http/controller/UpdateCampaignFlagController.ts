import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignFlagParamsSchema } from "#src/modules/campaign-state/domain/dto/RequestCampaignFlagDto";
import { UpdateCampaignFlagSchema } from "#src/modules/campaign-state/domain/dto/UpdateCampaignFlagDto";
import type { UpdateCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/UpdateCampaignFlagUseCase";

export class UpdateCampaignFlagController extends AbstractController {
  constructor(private readonly useCase: UpdateCampaignFlagUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignFlagParamsSchema.parse(request.params);
      const command = UpdateCampaignFlagSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
