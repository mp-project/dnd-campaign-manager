import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateCampaignFlagSchema } from "#src/modules/campaign-state/domain/dto/CreateCampaignFlagDto";
import { RequestCampaignFlagsParamsSchema } from "#src/modules/campaign-state/domain/dto/RequestCampaignFlagDto";
import type { CreateCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/CreateCampaignFlagUseCase";

export class CreateCampaignFlagController extends AbstractController {
  constructor(private readonly useCase: CreateCampaignFlagUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignFlagsParamsSchema.parse(request.params);
      const command = CreateCampaignFlagSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
