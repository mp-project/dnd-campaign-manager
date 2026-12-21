import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestQuestItemParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import { QuestLifecycleCommandSchema } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import type { RestoreQuestUseCase } from "#src/modules/quests/useCase/RestoreQuestUseCase";

export class RestoreQuestController extends AbstractController {
  constructor(private readonly useCase: RestoreQuestUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestQuestItemParamsSchema.parse(request.params);
      const command = QuestLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
