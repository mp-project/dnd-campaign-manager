import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { UpdateStorylineSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { UpdateStorylineUseCase } from "#src/modules/storylines/useCase/UpdateStorylineUseCase";

export class UpdateStorylineController extends AbstractController {
  constructor(private readonly useCase: UpdateStorylineUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineItemParamsSchema.parse(request.params);
      const command = UpdateStorylineSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
