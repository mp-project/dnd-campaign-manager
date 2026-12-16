import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import type { ListOwnMarketplacePackagesUseCase } from "#src/modules/marketplace/useCase/ListOwnMarketplacePackagesUseCase";

export class ListOwnMarketplacePackagesController extends AbstractController {
  constructor(private readonly useCase: ListOwnMarketplacePackagesUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext }) =>
    this.execute(async () => this.ok(await this.useCase.execute(request.requestContext)));
}
