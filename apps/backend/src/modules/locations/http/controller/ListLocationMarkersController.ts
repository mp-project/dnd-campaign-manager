import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import type { ListLocationMarkersUseCase } from "#src/modules/locations/useCase/ListLocationMarkersUseCase";

export class ListLocationMarkersController extends AbstractController {
  constructor(private readonly useCase: ListLocationMarkersUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
