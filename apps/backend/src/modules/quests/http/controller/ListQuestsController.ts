import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestQuestsParamsSchema,
  RequestQuestsQuerySchema,
} from "#src/modules/quests/domain/dto/RequestQuestDto";
import type { ListQuestsUseCase } from "#src/modules/quests/useCase/ListQuestsUseCase";

export class ListQuestsController extends AbstractController {
  constructor(private readonly useCase: ListQuestsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestQuestsParamsSchema.parse(request.params);
      const query = RequestQuestsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
