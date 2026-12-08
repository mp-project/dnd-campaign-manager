import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMonsterItemParamsSchema } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import { MonsterLifecycleCommandSchema } from "#src/modules/monsters/domain/dto/UpdateMonsterDto";
import type { DeleteMonsterUseCase } from "#src/modules/monsters/useCase/DeleteMonsterUseCase";

export class DeleteMonsterController extends AbstractController {
  constructor(private readonly useCase: DeleteMonsterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMonsterItemParamsSchema.parse(request.params);
      const command = MonsterLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
