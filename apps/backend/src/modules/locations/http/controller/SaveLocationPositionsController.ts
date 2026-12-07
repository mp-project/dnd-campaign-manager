import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationsParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import { SaveLocationPositionsSchema } from "#src/modules/locations/domain/dto/SaveLocationPositionsDto";
import type { SaveLocationPositionsUseCase } from "#src/modules/locations/useCase/SaveLocationPositionsUseCase";

export class SaveLocationPositionsController extends AbstractController {
  constructor(private readonly useCase: SaveLocationPositionsUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationsParamsSchema.parse(request.params);
      const command = SaveLocationPositionsSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
