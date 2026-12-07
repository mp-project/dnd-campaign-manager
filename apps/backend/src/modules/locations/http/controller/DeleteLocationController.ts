import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import { LocationLifecycleCommandSchema } from "#src/modules/locations/domain/dto/UpdateLocationDto";
import type { DeleteLocationUseCase } from "#src/modules/locations/useCase/DeleteLocationUseCase";

export class DeleteLocationController extends AbstractController {
  constructor(private readonly useCase: DeleteLocationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationItemParamsSchema.parse(request.params);
      const command = LocationLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
