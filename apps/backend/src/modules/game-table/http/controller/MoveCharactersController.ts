import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { MoveCharactersSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { MoveCharactersUseCase } from "#src/modules/game-table/useCase/MoveCharactersUseCase";

export class MoveCharactersController extends AbstractController {
  constructor(private readonly useCase: MoveCharactersUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = MoveCharactersSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
