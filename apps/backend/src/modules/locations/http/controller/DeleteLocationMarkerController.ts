import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  DeleteLocationMarkerSchema,
  RequestLocationMarkerParamsSchema,
} from "#src/modules/locations/domain/dto/RequestLocationMapDto";
import type { DeleteLocationMarkerUseCase } from "#src/modules/locations/useCase/DeleteLocationMarkerUseCase";

export class DeleteLocationMarkerController extends AbstractController {
  constructor(private readonly useCase: DeleteLocationMarkerUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationMarkerParamsSchema.parse(request.params);
      const { expectedVersion } = DeleteLocationMarkerSchema.parse(request.query);

      await this.useCase.execute(request.requestContext, { ...params, expectedVersion });

      return this.noContent();
    });
}
