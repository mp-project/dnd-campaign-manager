import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { DuplicateMonsterSchema } from "#src/modules/monsters/domain/dto/CreateMonsterDto";
import { RequestMonsterItemParamsSchema } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import type { DuplicateMonsterUseCase } from "#src/modules/monsters/useCase/DuplicateMonsterUseCase";

export class DuplicateMonsterController extends AbstractController {
  constructor(private readonly useCase: DuplicateMonsterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMonsterItemParamsSchema.parse(request.params);
      const command = DuplicateMonsterSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
