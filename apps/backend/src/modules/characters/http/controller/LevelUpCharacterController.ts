import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { LevelUpSchema } from "#src/modules/characters/domain/dto/LevelUpDto";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { LevelUpCharacterUseCase } from "#src/modules/characters/useCase/LevelUpCharacterUseCase";

export class LevelUpCharacterController extends AbstractController {
  constructor(private readonly useCase: LevelUpCharacterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId, characterId } = RequestCharacterItemParamsSchema.parse(request.params);
      const command = LevelUpSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, characterId, command }));
    });
}
