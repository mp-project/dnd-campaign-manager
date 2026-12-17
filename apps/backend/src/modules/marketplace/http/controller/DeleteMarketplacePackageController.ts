import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMarketplacePackageParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { DeleteMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/DeleteMarketplacePackageUseCase";

export class DeleteMarketplacePackageController extends AbstractController {
  constructor(private readonly useCase: DeleteMarketplacePackageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      await this.useCase.execute(request.requestContext, RequestMarketplacePackageParamsSchema.parse(request.params));

      return this.noContent();
    });
}
