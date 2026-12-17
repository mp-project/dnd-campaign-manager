import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestOfficialPackageParamsSchema, SetPackageOfferedSchema } from "#src/modules/official/domain/dto/OfficialDto";
import type { SetPackageOfferedUseCase } from "#src/modules/official/useCase/SetPackageOfferedUseCase";

export class SetPackageOfferedController extends AbstractController {
  constructor(private readonly useCase: SetPackageOfferedUseCase) {
    super();
  }

  handle = async (request: { requestContext: RequestContext; params: unknown; body: unknown }) =>
    this.execute(async () => {
      const { packageId } = RequestOfficialPackageParamsSchema.parse(request.params);
      const { offered } = SetPackageOfferedSchema.parse(request.body);

      await this.useCase.execute(request.requestContext, { packageId, offered });
      return this.noContent();
    });
}
