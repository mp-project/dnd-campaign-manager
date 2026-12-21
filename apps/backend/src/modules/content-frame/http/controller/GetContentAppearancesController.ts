import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestContentFrameParamsSchema } from "#src/modules/content-frame/domain/dto/RequestContentFrameDto";
import type { GetContentAppearancesUseCase } from "#src/modules/content-frame/useCase/GetContentAppearancesUseCase";

export class GetContentAppearancesController extends AbstractController {
  constructor(private readonly useCase: GetContentAppearancesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestContentFrameParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
