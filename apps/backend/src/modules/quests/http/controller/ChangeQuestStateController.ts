import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestQuestItemParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import { ChangeQuestStateSchema } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import type { ChangeQuestStateUseCase } from "#src/modules/quests/useCase/ChangeQuestStateUseCase";

export class ChangeQuestStateController extends AbstractController {
  constructor(private readonly useCase: ChangeQuestStateUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestQuestItemParamsSchema.parse(request.params);
      const command = ChangeQuestStateSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
