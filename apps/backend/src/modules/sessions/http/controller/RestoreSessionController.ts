import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import { SessionLifecycleCommandSchema } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { RestoreSessionUseCase } from "#src/modules/sessions/useCase/RestoreSessionUseCase";

export class RestoreSessionController extends AbstractController {
  constructor(private readonly useCase: RestoreSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const command = SessionLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
