import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { StorylineLifecycleCommandSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { DeleteStorylineUseCase } from "#src/modules/storylines/useCase/DeleteStorylineUseCase";

export class DeleteStorylineController extends AbstractController {
  constructor(private readonly useCase: DeleteStorylineUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineItemParamsSchema.parse(request.params);
      const command = StorylineLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
