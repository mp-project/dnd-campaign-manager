import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMarketplacePackageParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { GetMarketplacePackageUseCase } from "#src/modules/marketplace/useCase/GetMarketplacePackageUseCase";

export class GetMarketplacePackageController extends AbstractController {
  constructor(private readonly useCase: GetMarketplacePackageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(await this.useCase.execute(request.requestContext, RequestMarketplacePackageParamsSchema.parse(request.params))),
    );
}
