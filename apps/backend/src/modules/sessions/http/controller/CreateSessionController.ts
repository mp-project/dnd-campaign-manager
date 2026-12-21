import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateSessionSchema } from "#src/modules/sessions/domain/dto/CreateSessionDto";
import { RequestSessionsParamsSchema } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import type { CreateSessionUseCase } from "#src/modules/sessions/useCase/CreateSessionUseCase";

export class CreateSessionController extends AbstractController {
  constructor(private readonly useCase: CreateSessionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestSessionsParamsSchema.parse(request.params);
      const command = CreateSessionSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
