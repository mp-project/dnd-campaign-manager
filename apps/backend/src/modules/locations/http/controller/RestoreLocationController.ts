import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import { LocationLifecycleCommandSchema } from "#src/modules/locations/domain/dto/UpdateLocationDto";
import type { RestoreLocationUseCase } from "#src/modules/locations/useCase/RestoreLocationUseCase";

export class RestoreLocationController extends AbstractController {
  constructor(private readonly useCase: RestoreLocationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationItemParamsSchema.parse(request.params);
      const command = LocationLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
