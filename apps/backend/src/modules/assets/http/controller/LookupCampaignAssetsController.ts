import type { RequestContext } from "#core/http/requestContext";
import { AbstractController } from "#core/http/controller/AbstractController";
import { LookupAssetsSchema } from "#src/modules/assets/domain/dto/LookupAssetsDto";
import { RequestCampaignAssetsParamsSchema } from "#src/modules/assets/domain/dto/RequestAssetDto";
import type { LookupCampaignAssetsUseCase } from "#src/modules/assets/useCase/LookupCampaignAssetsUseCase";

export class LookupCampaignAssetsController extends AbstractController {
  constructor(private readonly useCase: LookupCampaignAssetsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignAssetsParamsSchema.parse(request.params);
      return this.ok(await this.useCase.execute(request.requestContext, campaignId, LookupAssetsSchema.parse(request.body)));
    });
}
