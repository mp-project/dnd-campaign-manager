import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { PreviewCharacterSchema } from "#src/modules/characters/domain/dto/PreviewCharacterDto";
import { RequestCharactersParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { PreviewCharacterUseCase } from "#src/modules/characters/useCase/PreviewCharacterUseCase";

export class PreviewCharacterController extends AbstractController {
  constructor(private readonly useCase: PreviewCharacterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCharactersParamsSchema.parse(request.params);
      const command = PreviewCharacterSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
