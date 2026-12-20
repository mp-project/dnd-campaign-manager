import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { ShowOnBoardSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { ShowOnBoardUseCase } from "#src/modules/game-table/useCase/ShowOnBoardUseCase";

export class ShowOnBoardController extends AbstractController {
  constructor(private readonly useCase: ShowOnBoardUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = ShowOnBoardSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
