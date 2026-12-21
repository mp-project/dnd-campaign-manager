import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestQuestItemParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import type { GetQuestUsagesUseCase } from "#src/modules/quests/useCase/GetQuestUsagesUseCase";

export class GetQuestUsagesController extends AbstractController {
  constructor(private readonly useCase: GetQuestUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestQuestItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
