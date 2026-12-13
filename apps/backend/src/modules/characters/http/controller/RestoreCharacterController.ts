import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import { CharacterLifecycleCommandSchema } from "#src/modules/characters/domain/dto/UpdateCharacterDto";
import type { RestoreCharacterUseCase } from "#src/modules/characters/useCase/RestoreCharacterUseCase";

export class RestoreCharacterController extends AbstractController {
  constructor(private readonly useCase: RestoreCharacterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCharacterItemParamsSchema.parse(request.params);
      const command = CharacterLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
