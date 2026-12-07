import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestLocationsParamsSchema,
  RequestLocationsQuerySchema,
} from "#src/modules/locations/domain/dto/RequestLocationDto";
import type { ListLocationsUseCase } from "#src/modules/locations/useCase/ListLocationsUseCase";

export class ListLocationsController extends AbstractController {
  constructor(private readonly useCase: ListLocationsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestLocationsParamsSchema.parse(request.params);
      const query = RequestLocationsQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
