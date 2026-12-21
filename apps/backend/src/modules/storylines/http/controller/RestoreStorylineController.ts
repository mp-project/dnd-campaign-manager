import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { StorylineLifecycleCommandSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { RestoreStorylineUseCase } from "#src/modules/storylines/useCase/RestoreStorylineUseCase";

export class RestoreStorylineController extends AbstractController {
  constructor(private readonly useCase: RestoreStorylineUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineItemParamsSchema.parse(request.params);
      const command = StorylineLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
