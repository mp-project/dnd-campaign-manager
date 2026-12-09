import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestFactionItemParamsSchema } from "#src/modules/factions/domain/dto/RequestFactionDto";
import type { GetFactionUsagesUseCase } from "#src/modules/factions/useCase/GetFactionUsagesUseCase";

export class GetFactionUsagesController extends AbstractController {
  constructor(private readonly useCase: GetFactionUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestFactionItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
