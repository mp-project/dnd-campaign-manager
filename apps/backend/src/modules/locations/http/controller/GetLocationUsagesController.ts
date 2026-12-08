import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";
import type { GetLocationUsagesUseCase } from "#src/modules/locations/useCase/GetLocationUsagesUseCase";

export class GetLocationUsagesController extends AbstractController {
  constructor(private readonly useCase: GetLocationUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestLocationItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
