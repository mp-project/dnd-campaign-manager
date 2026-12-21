import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAssetLicenseParamsSchema, UpdateAssetLanguageSchema } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { UpdateAssetLanguageUseCase } from "#src/modules/assets/useCase/UpdateAssetLanguageUseCase";

export class UpdateAssetLanguageController extends AbstractController {
  constructor(private readonly updateAssetLanguageUseCase: UpdateAssetLanguageUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetLicenseParamsSchema.parse(request.params);
      const command = UpdateAssetLanguageSchema.parse(request.body);

      return this.ok(await this.updateAssetLanguageUseCase.execute(request.requestContext, { ...params, command }));
    });
}
