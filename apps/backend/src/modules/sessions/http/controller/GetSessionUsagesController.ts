import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import type { GetSessionUsagesUseCase } from "#src/modules/sessions/useCase/GetSessionUsagesUseCase";

export class GetSessionUsagesController extends AbstractController {
  constructor(private readonly useCase: GetSessionUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
