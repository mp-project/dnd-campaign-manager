import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMarketplacePackageParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { WithdrawMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/WithdrawMarketplacePackageUseCase";

export class WithdrawMarketplacePackageController extends AbstractController {
  constructor(private readonly useCase: WithdrawMarketplacePackageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      await this.useCase.execute(request.requestContext, RequestMarketplacePackageParamsSchema.parse(request.params));

      return this.noContent();
    });
}
