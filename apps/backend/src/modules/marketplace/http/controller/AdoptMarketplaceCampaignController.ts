import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMarketplacePackageParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { AdoptMarketplaceCampaignUseCase } from "#src/modules/marketplace/useCase/AdoptMarketplaceCampaignUseCase";

export class AdoptMarketplaceCampaignController extends AbstractController {
  constructor(private readonly useCase: AdoptMarketplaceCampaignUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.accepted(await this.useCase.execute(request.requestContext, RequestMarketplacePackageParamsSchema.parse(request.params))),
    );
}
