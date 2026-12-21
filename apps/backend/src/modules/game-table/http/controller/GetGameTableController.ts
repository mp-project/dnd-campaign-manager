import { AbstractController } from "#core/http/controller/AbstractController";
import { RequestGameTableParamsSchema } from "#src/modules/game-table/domain/dto/RequestGameTableDto";
import type { GetGameTableUseCase } from "#src/modules/game-table/useCase/GetGameTableUseCase";

export class GetGameTableController extends AbstractController {
  constructor(private readonly useCase: GetGameTableUseCase) {
    super();
  }

  handle = async (request: { params: unknown }) =>
    this.execute(async () => {
      const params = RequestGameTableParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(params));
    });
}
