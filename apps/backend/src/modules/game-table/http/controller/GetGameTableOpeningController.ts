import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import type { GetGameTableOpeningUseCase } from "#src/modules/game-table/useCase/GetGameTableOpeningUseCase";

export class GetGameTableOpeningController extends AbstractController {
  constructor(private readonly useCase: GetGameTableOpeningUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
