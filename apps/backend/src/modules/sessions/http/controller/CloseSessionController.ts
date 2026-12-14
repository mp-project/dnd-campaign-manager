import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import { CloseSessionSchema } from "#src/modules/sessions/domain/dto/CloseSessionDto";
import type { CloseSessionUseCase } from "#src/modules/sessions/useCase/CloseSessionUseCase";

export class CloseSessionController extends AbstractController {
  constructor(private readonly useCase: CloseSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const command = CloseSessionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
