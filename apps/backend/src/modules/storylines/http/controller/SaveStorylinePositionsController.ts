import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { SaveStorylinePositionsSchema } from "#src/modules/storylines/domain/dto/SaveStorylinePositionsDto";
import type { SaveStorylinePositionsUseCase } from "#src/modules/storylines/useCase/SaveStorylinePositionsUseCase";

export class SaveStorylinePositionsController extends AbstractController {
  constructor(private readonly useCase: SaveStorylinePositionsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineItemParamsSchema.parse(request.params);
      const command = SaveStorylinePositionsSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
