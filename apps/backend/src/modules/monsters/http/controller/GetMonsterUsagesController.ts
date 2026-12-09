import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestMonsterItemParamsSchema } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import type { GetMonsterUsagesUseCase } from "#src/modules/monsters/useCase/GetMonsterUsagesUseCase";

export class GetMonsterUsagesController extends AbstractController {
  constructor(private readonly useCase: GetMonsterUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestMonsterItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
