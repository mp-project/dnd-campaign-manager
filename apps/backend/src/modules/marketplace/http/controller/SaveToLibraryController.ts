import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { SaveToLibrarySchema } from "#src/modules/marketplace/domain/dto/LibraryCopyDto";
import { RequestMarketplaceCampaignParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { SaveToLibraryUseCase } from "#src/modules/marketplace/useCase/SaveToLibraryUseCase";

export class SaveToLibraryController extends AbstractController {
  constructor(private readonly useCase: SaveToLibraryUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMarketplaceCampaignParamsSchema.parse(request.params);
      const command = SaveToLibrarySchema.parse(request.body);

      return this.accepted(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
