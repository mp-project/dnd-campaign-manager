import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignFlagsParamsSchema } from "#src/modules/campaign-state/domain/dto/RequestCampaignFlagDto";
import type { ListCampaignFlagsUseCase } from "#src/modules/campaign-state/useCase/ListCampaignFlagsUseCase";

export class ListCampaignFlagsController extends AbstractController {
  constructor(private readonly useCase: ListCampaignFlagsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignFlagsParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
