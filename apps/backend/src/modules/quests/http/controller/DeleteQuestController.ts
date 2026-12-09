import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestQuestItemParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import { QuestLifecycleCommandSchema } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import type { DeleteQuestUseCase } from "#src/modules/quests/useCase/DeleteQuestUseCase";

export class DeleteQuestController extends AbstractController {
  constructor(private readonly useCase: DeleteQuestUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestQuestItemParamsSchema.parse(request.params);
      const command = QuestLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
