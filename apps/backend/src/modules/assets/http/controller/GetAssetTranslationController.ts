import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAssetTranslationParamsSchema } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { GetAssetTranslationUseCase } from "#src/modules/assets/useCase/GetAssetTranslationUseCase";

export class GetAssetTranslationController extends AbstractController {
  constructor(private readonly getAssetTranslationUseCase: GetAssetTranslationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () =>
      this.ok(await this.getAssetTranslationUseCase.execute(request.requestContext, RequestAssetTranslationParamsSchema.parse(request.params))),
    );
}
