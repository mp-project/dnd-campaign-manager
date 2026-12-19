import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAssetLicenseParamsSchema, UpdateAssetLicenseSchema } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { UpdateAssetLicenseUseCase } from "#src/modules/assets/useCase/UpdateAssetLicenseUseCase";

export class UpdateAssetLicenseController extends AbstractController {
  constructor(private readonly updateAssetLicenseUseCase: UpdateAssetLicenseUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetLicenseParamsSchema.parse(request.params);
      const command = UpdateAssetLicenseSchema.parse(request.body);

      return this.ok(await this.updateAssetLicenseUseCase.execute(request.requestContext, { ...params, command }));
    });
}
