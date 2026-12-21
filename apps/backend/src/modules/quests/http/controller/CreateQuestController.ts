import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateQuestSchema } from "#src/modules/quests/domain/dto/CreateQuestDto";
import { RequestQuestsParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import type { CreateQuestUseCase } from "#src/modules/quests/useCase/CreateQuestUseCase";

export class CreateQuestController extends AbstractController {
  constructor(private readonly useCase: CreateQuestUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestQuestsParamsSchema.parse(request.params);
      const command = CreateQuestSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
