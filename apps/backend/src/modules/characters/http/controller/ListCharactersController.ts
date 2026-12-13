import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestCharactersParamsSchema,
  RequestCharactersQuerySchema,
} from "#src/modules/characters/domain/dto/RequestCharacterDto";
import type { ListCharactersUseCase } from "#src/modules/characters/useCase/ListCharactersUseCase";

export class ListCharactersController extends AbstractController {
  constructor(private readonly useCase: ListCharactersUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCharactersParamsSchema.parse(request.params);
      const query = RequestCharactersQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
