import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CopyFromLibrarySchema } from "#src/modules/marketplace/domain/dto/LibraryCopyDto";
import { RequestMarketplaceCampaignParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { CopyFromLibraryUseCase } from "#src/modules/marketplace/useCase/CopyFromLibraryUseCase";

export class CopyFromLibraryController extends AbstractController {
  constructor(private readonly useCase: CopyFromLibraryUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMarketplaceCampaignParamsSchema.parse(request.params);
      const command = CopyFromLibrarySchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
