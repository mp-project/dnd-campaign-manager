import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateCharacterSchema } from "#src/modules/characters/domain/dto/CreateCharacterDto";
import { RequestCharactersParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { CreateCharacterUseCase } from "#src/modules/characters/useCase/CreateCharacterUseCase";

export class CreateCharacterController extends AbstractController {
  constructor(private readonly useCase: CreateCharacterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCharactersParamsSchema.parse(request.params);
      const command = CreateCharacterSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
