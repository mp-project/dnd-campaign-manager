import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylinesParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { RequestStorylinesQuerySchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import type { ListStorylinesUseCase } from "#src/modules/storylines/useCase/ListStorylinesUseCase";

export class ListStorylinesController extends AbstractController {
  constructor(private readonly useCase: ListStorylinesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylinesParamsSchema.parse(request.params);
      const query = RequestStorylinesQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, query }));
    });
}
