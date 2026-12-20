import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { ChangePresentSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { ChangePresentUseCase } from "#src/modules/game-table/useCase/ChangePresentUseCase";

export class ChangePresentController extends AbstractController {
  constructor(private readonly useCase: ChangePresentUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = ChangePresentSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
