import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAssetTranslationParamsSchema, UpdateAssetTranslationSchema } from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { UpdateAssetTranslationUseCase } from "#src/modules/assets/useCase/UpdateAssetTranslationUseCase";

export class UpdateAssetTranslationController extends AbstractController {
  constructor(private readonly updateAssetTranslationUseCase: UpdateAssetTranslationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetTranslationParamsSchema.parse(request.params);
      const command = UpdateAssetTranslationSchema.parse(request.body);

      return this.ok(await this.updateAssetTranslationUseCase.execute(request.requestContext, { ...params, command }));
    });
}
