import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestNpcItemParamsSchema } from "#src/modules/npcs/domain/dto/RequestNpcDto";
import { NpcLifecycleCommandSchema } from "#src/modules/npcs/domain/dto/UpdateNpcDto";
import type { DeleteNpcUseCase } from "#src/modules/npcs/useCase/DeleteNpcUseCase";

export class DeleteNpcController extends AbstractController {
  constructor(private readonly useCase: DeleteNpcUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestNpcItemParamsSchema.parse(request.params);
      const command = NpcLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
