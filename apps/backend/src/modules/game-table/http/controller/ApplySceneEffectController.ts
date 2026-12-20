import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableEffectParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { ApplySceneEffectSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { ApplySceneEffectUseCase } from "#src/modules/game-table/useCase/ApplySceneEffectUseCase";

export class ApplySceneEffectController extends AbstractController {
  constructor(private readonly useCase: ApplySceneEffectUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableEffectParamsSchema.parse(request.params);
      const command = ApplySceneEffectSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
