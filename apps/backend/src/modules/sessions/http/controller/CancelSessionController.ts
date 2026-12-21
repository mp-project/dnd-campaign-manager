import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import { CancelSessionSchema } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { CancelSessionUseCase } from "#src/modules/sessions/useCase/CancelSessionUseCase";

export class CancelSessionController extends AbstractController {
  constructor(private readonly useCase: CancelSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const command = CancelSessionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
