import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestFactionItemParamsSchema } from "#src/modules/factions/domain/dto/RequestFactionDto";
import { UpdateFactionSchema } from "#src/modules/factions/domain/dto/UpdateFactionDto";
import type { UpdateFactionUseCase } from "#src/modules/factions/useCase/UpdateFactionUseCase";

export class UpdateFactionController extends AbstractController {
  constructor(private readonly useCase: UpdateFactionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestFactionItemParamsSchema.parse(request.params);
      const command = UpdateFactionSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
