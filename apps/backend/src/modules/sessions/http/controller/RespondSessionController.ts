import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import { RespondSessionSchema } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { RespondSessionUseCase } from "#src/modules/sessions/useCase/RespondSessionUseCase";

export class RespondSessionController extends AbstractController {
  constructor(private readonly useCase: RespondSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const command = RespondSessionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
