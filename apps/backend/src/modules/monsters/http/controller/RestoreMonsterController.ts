import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMonsterItemParamsSchema } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import { MonsterLifecycleCommandSchema } from "#src/modules/monsters/domain/dto/UpdateMonsterDto";
import type { RestoreMonsterUseCase } from "#src/modules/monsters/useCase/RestoreMonsterUseCase";

export class RestoreMonsterController extends AbstractController {
  constructor(private readonly useCase: RestoreMonsterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMonsterItemParamsSchema.parse(request.params);
      const command = MonsterLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
