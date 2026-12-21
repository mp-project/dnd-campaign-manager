import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { AdoptMarketplacePackageSchema } from "#src/modules/marketplace/domain/dto/AdoptMarketplacePackageDto";
import { RequestMarketplaceCampaignParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { AdoptMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/AdoptMarketplacePackageUseCase";

export class AdoptMarketplacePackageController extends AbstractController {
  constructor(private readonly useCase: AdoptMarketplacePackageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMarketplaceCampaignParamsSchema.parse(request.params);
      const command = AdoptMarketplacePackageSchema.parse(request.body);

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
