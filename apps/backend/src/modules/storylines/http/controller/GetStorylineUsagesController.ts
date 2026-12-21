import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import type { GetStorylineUsagesUseCase } from "#src/modules/storylines/useCase/GetStorylineUsagesUseCase";

export class GetStorylineUsagesController extends AbstractController {
  constructor(private readonly useCase: GetStorylineUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
