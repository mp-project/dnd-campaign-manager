import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestMonstersParamsSchema,
  RequestMonstersQuerySchema,
} from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import type { ListMonstersUseCase } from "#src/modules/monsters/useCase/ListMonstersUseCase";

export class ListMonstersController extends AbstractController {
  constructor(private readonly useCase: ListMonstersUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestMonstersParamsSchema.parse(request.params);
      const query = RequestMonstersQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
