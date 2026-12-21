import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { StartGameTableSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { StartGameTableUseCase } from "#src/modules/game-table/useCase/StartGameTableUseCase";

export class StartGameTableController extends AbstractController {
  constructor(private readonly useCase: StartGameTableUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = StartGameTableSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
