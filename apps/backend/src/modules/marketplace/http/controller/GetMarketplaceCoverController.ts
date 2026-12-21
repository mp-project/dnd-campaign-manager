import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestMarketplaceCoverParamsSchema } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type { GetMarketplaceCoverUseCase } from "#src/modules/marketplace/useCase/GetMarketplaceCoverUseCase";

export class GetMarketplaceCoverController extends AbstractController {
  constructor(private readonly useCase: GetMarketplaceCoverUseCase) {
    super();
  }

  handle = async (request: { params: unknown }) =>
    this.execute(async () => {
      const cover = await this.useCase.execute(RequestMarketplaceCoverParamsSchema.parse(request.params));

      return this.ok(cover.stream, cover.headers);
    });
}
