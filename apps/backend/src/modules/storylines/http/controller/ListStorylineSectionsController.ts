import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylinesParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { RequestStorylineSectionsQuerySchema } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import type { ListStorylineSectionsUseCase } from "#src/modules/storylines/useCase/ListStorylineSectionsUseCase";

export class ListStorylineSectionsController extends AbstractController {
  constructor(private readonly useCase: ListStorylineSectionsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylinesParamsSchema.parse(request.params);
      const query = RequestStorylineSectionsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, query }));
    });
}
