import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { ChangeSceneSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { ChangeSceneUseCase } from "#src/modules/game-table/useCase/ChangeSceneUseCase";

export class ChangeSceneController extends AbstractController {
  constructor(private readonly useCase: ChangeSceneUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);
      const command = ChangeSceneSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
