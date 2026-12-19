import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestAssetLicenseParamsSchema } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { GetAssetLicenseUseCase } from "#src/modules/assets/useCase/GetAssetLicenseUseCase";

export class GetAssetLicenseController extends AbstractController {
  constructor(private readonly getAssetLicenseUseCase: GetAssetLicenseUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestAssetLicenseParamsSchema.parse(request.params);

      return this.ok(await this.getAssetLicenseUseCase.execute(request.requestContext, params));
    });
}
