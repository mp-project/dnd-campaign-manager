import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestNpcsParamsSchema,
  RequestNpcsQuerySchema,
} from "#src/modules/npcs/domain/dto/RequestNpcDto";
import type { ListNpcsUseCase } from "#src/modules/npcs/useCase/ListNpcsUseCase";

export class ListNpcsController extends AbstractController {
  constructor(private readonly useCase: ListNpcsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestNpcsParamsSchema.parse(request.params);
      const query = RequestNpcsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
