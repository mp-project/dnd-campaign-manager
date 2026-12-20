import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestContentFrameParamsSchema } from "#src/modules/content-frame/domain/dto/RequestContentFrameDto";
import type { GetContentFrameUseCase } from "#src/modules/content-frame/useCase/GetContentFrameUseCase";

export class GetContentFrameController extends AbstractController {
  constructor(private readonly useCase: GetContentFrameUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestContentFrameParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
