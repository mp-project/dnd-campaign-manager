import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { PauseGameTableSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { PauseGameTableUseCase } from "#src/modules/game-table/useCase/PauseGameTableUseCase";

export class PauseGameTableController extends AbstractController {
  constructor(private readonly useCase: PauseGameTableUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = PauseGameTableSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
