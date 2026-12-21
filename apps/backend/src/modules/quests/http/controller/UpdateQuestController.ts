import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestQuestItemParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import { UpdateQuestSchema } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import type { UpdateQuestUseCase } from "#src/modules/quests/useCase/UpdateQuestUseCase";

export class UpdateQuestController extends AbstractController {
  constructor(private readonly useCase: UpdateQuestUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestQuestItemParamsSchema.parse(request.params);
      const command = UpdateQuestSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
