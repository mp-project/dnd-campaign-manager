import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestFactionItemParamsSchema } from "#src/modules/factions/domain/dto/RequestFactionDto";
import type { GetFactionUseCase } from "#src/modules/factions/useCase/GetFactionUseCase";

export class GetFactionController extends AbstractController {
  constructor(private readonly useCase: GetFactionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestFactionItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
