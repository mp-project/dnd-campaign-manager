import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineSectionItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import { StorylineLifecycleCommandSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { PurgeStorylineSectionUseCase } from "#src/modules/storylines/useCase/PurgeStorylineSectionUseCase";

export class PurgeStorylineSectionController extends AbstractController {
  constructor(private readonly useCase: PurgeStorylineSectionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineSectionItemParamsSchema.parse(request.params);
      const command = StorylineLifecycleCommandSchema.parse(request.body);

      await this.useCase.execute(request.requestContext, { ...params, command });

      return this.noContent();
    });
}
