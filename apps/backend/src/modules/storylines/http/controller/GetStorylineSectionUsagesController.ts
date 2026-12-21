import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineSectionItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import type { GetStorylineSectionUsagesUseCase } from "#src/modules/storylines/useCase/GetStorylineSectionUsagesUseCase";

export class GetStorylineSectionUsagesController extends AbstractController {
  constructor(private readonly useCase: GetStorylineSectionUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineSectionItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
