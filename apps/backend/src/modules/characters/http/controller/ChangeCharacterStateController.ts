import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ChangeCharacterStateSchema } from "#src/modules/characters/domain/dto/ChangeCharacterStateDto";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { ChangeCharacterStateUseCase } from "#src/modules/characters/useCase/ChangeCharacterStateUseCase";

export class ChangeCharacterStateController extends AbstractController {
  constructor(private readonly useCase: ChangeCharacterStateUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId, characterId } = RequestCharacterItemParamsSchema.parse(request.params);
      const command = ChangeCharacterStateSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, characterId, command }));
    });
}
