import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMonsterItemParamsSchema } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import { UpdateMonsterSchema } from "#src/modules/monsters/domain/dto/UpdateMonsterDto";
import type { UpdateMonsterUseCase } from "#src/modules/monsters/useCase/UpdateMonsterUseCase";

export class UpdateMonsterController extends AbstractController {
  constructor(private readonly useCase: UpdateMonsterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMonsterItemParamsSchema.parse(request.params);
      const command = UpdateMonsterSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
