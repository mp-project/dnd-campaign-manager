import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMarketplacePackageListQuerySchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { ListMarketplacePackagesUseCase } from "#src/modules/marketplace/useCase/ListMarketplacePackagesUseCase";

export class ListMarketplacePackagesController extends AbstractController {
  constructor(private readonly useCase: ListMarketplacePackagesUseCase) {
    super();
  }

  handle = async (request: { query: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(await this.useCase.execute(request.requestContext, RequestMarketplacePackageListQuerySchema.parse(request.query))),
    );
}
