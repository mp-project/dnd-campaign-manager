import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCharacterItemParamsSchema } from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { GetCharacterUsagesUseCase } from "#src/modules/characters/useCase/GetCharacterUsagesUseCase";

export class GetCharacterUsagesController extends AbstractController {
  constructor(private readonly useCase: GetCharacterUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestCharacterItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
