import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestContentLanguagesParamsSchema } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { ListContentLanguagesUseCase } from "#src/modules/assets/useCase/ListContentLanguagesUseCase";

export class ListContentLanguagesController extends AbstractController {
  constructor(private readonly listContentLanguagesUseCase: ListContentLanguagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestContentLanguagesParamsSchema.parse(request.params);

      return this.ok(await this.listContentLanguagesUseCase.execute(request.requestContext, campaignId));
    });
}
