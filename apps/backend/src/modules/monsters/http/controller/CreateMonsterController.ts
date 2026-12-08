import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateMonsterSchema } from "#src/modules/monsters/domain/dto/CreateMonsterDto";
import { RequestMonstersParamsSchema } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import type { CreateMonsterUseCase } from "#src/modules/monsters/useCase/CreateMonsterUseCase";

export class CreateMonsterController extends AbstractController {
  constructor(private readonly useCase: CreateMonsterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestMonstersParamsSchema.parse(request.params);
      const command = CreateMonsterSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
