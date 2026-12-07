import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationMarkerParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationMapDto";
import { UpdateLocationMarkerSchema } from "#src/modules/locations/domain/dto/UpdateLocationMarkerDto";
import type { UpdateLocationMarkerUseCase } from "#src/modules/locations/useCase/UpdateLocationMarkerUseCase";

export class UpdateLocationMarkerController extends AbstractController {
  constructor(private readonly useCase: UpdateLocationMarkerUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationMarkerParamsSchema.parse(request.params);
      const command = UpdateLocationMarkerSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
