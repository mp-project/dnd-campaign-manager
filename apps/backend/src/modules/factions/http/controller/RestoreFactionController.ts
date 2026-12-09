import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestFactionItemParamsSchema } from "#src/modules/factions/domain/dto/RequestFactionDto";
import { FactionLifecycleCommandSchema } from "#src/modules/factions/domain/dto/UpdateFactionDto";
import type { RestoreFactionUseCase } from "#src/modules/factions/useCase/RestoreFactionUseCase";

export class RestoreFactionController extends AbstractController {
  constructor(private readonly useCase: RestoreFactionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestFactionItemParamsSchema.parse(request.params);
      const command = FactionLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
