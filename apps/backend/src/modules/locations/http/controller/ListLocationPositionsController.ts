import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationPositionsQuerySchema } from "#src/modules/locations/domain/dto/RequestLocationMapDto";
import { RequestLocationsParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import type { ListLocationPositionsUseCase } from "#src/modules/locations/useCase/ListLocationPositionsUseCase";

export class ListLocationPositionsController extends AbstractController {
  constructor(private readonly useCase: ListLocationPositionsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationsParamsSchema.parse(request.params);
      const query = RequestLocationPositionsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, ...query }));
    });
}
