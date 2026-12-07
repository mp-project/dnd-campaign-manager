import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateLocationMarkerSchema } from "#src/modules/locations/domain/dto/CreateLocationMarkerDto";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import type { CreateLocationMarkerUseCase } from "#src/modules/locations/useCase/CreateLocationMarkerUseCase";

export class CreateLocationMarkerController extends AbstractController {
  constructor(private readonly useCase: CreateLocationMarkerUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationItemParamsSchema.parse(request.params);
      const command = CreateLocationMarkerSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
