import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAssetTranslationsParamsSchema, RequestAssetTranslationsQuerySchema } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { ListAssetTranslationsUseCase } from "#src/modules/assets/useCase/ListAssetTranslationsUseCase";

export class ListAssetTranslationsController extends AbstractController {
  constructor(private readonly listAssetTranslationsUseCase: ListAssetTranslationsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetTranslationsParamsSchema.parse(request.params);
      const query = RequestAssetTranslationsQuerySchema.parse(request.query);

      return this.ok(await this.listAssetTranslationsUseCase.execute(request.requestContext, { ...params, ...query }));
    });
}
