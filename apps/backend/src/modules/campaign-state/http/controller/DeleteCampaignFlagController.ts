import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignFlagParamsSchema } from "#src/modules/campaign-state/domain/dto/RequestCampaignFlagDto";
import { DeleteCampaignFlagSchema } from "#src/modules/campaign-state/domain/dto/UpdateCampaignFlagDto";
import type { DeleteCampaignFlagUseCase } from "#src/modules/campaign-state/useCase/DeleteCampaignFlagUseCase";

export class DeleteCampaignFlagController extends AbstractController {
  constructor(private readonly useCase: DeleteCampaignFlagUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCampaignFlagParamsSchema.parse(request.params);
      const { expectedVersion } = DeleteCampaignFlagSchema.parse(request.query);

      await this.useCase.execute(request.requestContext, { ...params, expectedVersion });

      return this.noContent();
    });
}
