import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylinesParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { CreateStorylineSchema } from "#src/modules/storylines/domain/dto/CreateStorylineDto";
import type { CreateStorylineUseCase } from "#src/modules/storylines/useCase/CreateStorylineUseCase";

export class CreateStorylineController extends AbstractController {
  constructor(private readonly useCase: CreateStorylineUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylinesParamsSchema.parse(request.params);
      const command = CreateStorylineSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
