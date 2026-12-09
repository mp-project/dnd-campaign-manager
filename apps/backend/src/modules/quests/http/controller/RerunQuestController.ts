import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestQuestItemParamsSchema } from "#src/modules/quests/domain/dto/RequestQuestDto";
import { RerunQuestSchema } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import type { RerunQuestUseCase } from "#src/modules/quests/useCase/RerunQuestUseCase";

export class RerunQuestController extends AbstractController {
  constructor(private readonly useCase: RerunQuestUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestQuestItemParamsSchema.parse(request.params);
      const { expectedVersion } = RerunQuestSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, expectedVersion }));
    });
}
