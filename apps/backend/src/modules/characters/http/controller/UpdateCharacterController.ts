import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import { UpdateCharacterSchema } from "#src/modules/characters/domain/dto/UpdateCharacterDto";
import type { UpdateCharacterUseCase } from "#src/modules/characters/useCase/UpdateCharacterUseCase";

export class UpdateCharacterController extends AbstractController {
  constructor(private readonly useCase: UpdateCharacterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCharacterItemParamsSchema.parse(request.params);
      const command = UpdateCharacterSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
