import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ImportAssetTranslationsSchema, RequestAssetTranslationsParamsSchema } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { ImportAssetTranslationsUseCase } from "#src/modules/assets/useCase/ImportAssetTranslationsUseCase";

export class ImportAssetTranslationsController extends AbstractController {
  constructor(private readonly importAssetTranslationsUseCase: ImportAssetTranslationsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetTranslationsParamsSchema.parse(request.params);
      const command = ImportAssetTranslationsSchema.parse(request.body);

      return this.ok(await this.importAssetTranslationsUseCase.execute(request.requestContext, { ...params, command }));
    });
}
