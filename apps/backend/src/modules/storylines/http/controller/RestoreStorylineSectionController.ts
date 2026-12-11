import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineSectionItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import { StorylineLifecycleCommandSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { RestoreStorylineSectionUseCase } from "#src/modules/storylines/useCase/RestoreStorylineSectionUseCase";

export class RestoreStorylineSectionController extends AbstractController {
  constructor(private readonly useCase: RestoreStorylineSectionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineSectionItemParamsSchema.parse(request.params);
      const command = StorylineLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
