import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestFactionsParamsSchema,
  RequestFactionsQuerySchema,
} from "#src/modules/factions/domain/dto/RequestFactionDto";
import type { ListFactionsUseCase } from "#src/modules/factions/useCase/ListFactionsUseCase";

export class ListFactionsController extends AbstractController {
  constructor(private readonly useCase: ListFactionsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestFactionsParamsSchema.parse(request.params);
      const query = RequestFactionsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
