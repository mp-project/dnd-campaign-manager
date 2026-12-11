import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestStorylineSectionsParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import { CreateStorylineSectionSchema } from "#src/modules/storylines/domain/dto/CreateStorylineSectionDto";
import type { CreateStorylineSectionUseCase } from "#src/modules/storylines/useCase/CreateStorylineSectionUseCase";

export class CreateStorylineSectionController extends AbstractController {
  constructor(private readonly useCase: CreateStorylineSectionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestStorylineSectionsParamsSchema.parse(request.params);
      const command = { ...CreateStorylineSectionSchema.parse(request.body), storylineId: params.storylineId };

      return this.created(await this.useCase.execute(request.requestContext, { campaignId: params.campaignId, command }));
    });
}
