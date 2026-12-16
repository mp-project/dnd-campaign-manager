import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateMarketplacePackageSchema } from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import { RequestMarketplaceCampaignParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { SubmitMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/SubmitMarketplacePackageUseCase";

export class SubmitMarketplacePackageController extends AbstractController {
  constructor(private readonly useCase: SubmitMarketplacePackageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMarketplaceCampaignParamsSchema.parse(request.params);
      const command = CreateMarketplacePackageSchema.parse(request.body);

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
