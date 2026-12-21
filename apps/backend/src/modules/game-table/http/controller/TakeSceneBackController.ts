import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { TakeSceneBackSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TakeSceneBackUseCase } from "#src/modules/game-table/useCase/TakeSceneBackUseCase";

export class TakeSceneBackController extends AbstractController {
  constructor(private readonly useCase: TakeSceneBackUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = TakeSceneBackSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
