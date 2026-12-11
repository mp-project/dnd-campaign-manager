import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineSectionItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import { UpdateStorylineSectionSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineSectionDto";
import type { UpdateStorylineSectionUseCase } from "#src/modules/storylines/useCase/UpdateStorylineSectionUseCase";

export class UpdateStorylineSectionController extends AbstractController {
  constructor(private readonly useCase: UpdateStorylineSectionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineSectionItemParamsSchema.parse(request.params);
      const command = UpdateStorylineSectionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
