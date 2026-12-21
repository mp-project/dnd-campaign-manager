import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import { SessionLifecycleCommandSchema } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { DeleteSessionUseCase } from "#src/modules/sessions/useCase/DeleteSessionUseCase";

export class DeleteSessionController extends AbstractController {
  constructor(private readonly useCase: DeleteSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const command = SessionLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
