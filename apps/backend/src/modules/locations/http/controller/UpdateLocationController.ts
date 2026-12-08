import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import { UpdateLocationSchema } from "#src/modules/locations/domain/dto/UpdateLocationDto";
import type { UpdateLocationUseCase } from "#src/modules/locations/useCase/UpdateLocationUseCase";

export class UpdateLocationController extends AbstractController {
  constructor(private readonly useCase: UpdateLocationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationItemParamsSchema.parse(request.params);
      const command = UpdateLocationSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
