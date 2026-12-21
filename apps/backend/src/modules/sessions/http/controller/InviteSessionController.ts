import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestSessionItemParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import { InviteSessionSchema } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { InviteSessionUseCase } from "#src/modules/sessions/useCase/InviteSessionUseCase";

export class InviteSessionController extends AbstractController {
  constructor(private readonly useCase: InviteSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestSessionItemParamsSchema.parse(request.params);
      const command = InviteSessionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
