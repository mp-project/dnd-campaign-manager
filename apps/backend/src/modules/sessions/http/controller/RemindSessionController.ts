import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import type { RemindSessionUseCase } from "#src/modules/sessions/useCase/RemindSessionUseCase";

export class RemindSessionController extends AbstractController {
  constructor(private readonly useCase: RemindSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
