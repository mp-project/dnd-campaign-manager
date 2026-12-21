import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { MarketplaceSelectionSchema } from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import { RequestMarketplaceCampaignParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { PreviewMarketplaceSelectionUseCase } from "#src/modules/marketplace/useCase/PreviewMarketplaceSelectionUseCase";

export class PreviewMarketplaceSelectionController extends AbstractController {
  constructor(private readonly useCase: PreviewMarketplaceSelectionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMarketplaceCampaignParamsSchema.parse(request.params);
      const command = MarketplaceSelectionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
