import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateLocationSchema } from "#src/modules/locations/domain/dto/CreateLocationDto";
import { RequestLocationsParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import type { CreateLocationUseCase } from "#src/modules/locations/useCase/CreateLocationUseCase";

export class CreateLocationController extends AbstractController {
  constructor(private readonly useCase: CreateLocationUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestLocationsParamsSchema.parse(request.params);
      const command = CreateLocationSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
