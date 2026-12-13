import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import { CharacterLifecycleCommandSchema } from "#src/modules/characters/domain/dto/UpdateCharacterDto";
import type { DeleteCharacterUseCase } from "#src/modules/characters/useCase/DeleteCharacterUseCase";

export class DeleteCharacterController extends AbstractController {
  constructor(private readonly useCase: DeleteCharacterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCharacterItemParamsSchema.parse(request.params);
      const command = CharacterLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
