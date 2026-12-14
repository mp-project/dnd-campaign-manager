import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestSessionsParamsSchema,
  RequestSessionsQuerySchema,
} from "#src/modules/sessions/domain/dto/RequestSessionDto";
import type { ListSessionsUseCase } from "#src/modules/sessions/useCase/ListSessionsUseCase";

export class ListSessionsController extends AbstractController {
  constructor(private readonly useCase: ListSessionsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestSessionsParamsSchema.parse(request.params);
      const query = RequestSessionsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
