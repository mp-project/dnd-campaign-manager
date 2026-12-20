import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestGameTableVisitParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import { UpdateGameTableVisitSchema } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { UpdateGameTableVisitUseCase } from "#src/modules/game-table/useCase/UpdateGameTableVisitUseCase";

export class UpdateGameTableVisitController extends AbstractController {
  constructor(private readonly useCase: UpdateGameTableVisitUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestGameTableVisitParamsSchema.parse(request.params);
      const command = UpdateGameTableVisitSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
