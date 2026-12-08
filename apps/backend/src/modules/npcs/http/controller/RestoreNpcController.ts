import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestNpcItemParamsSchema } from "#src/modules/npcs/domain/dto/RequestNpcDto";
import { NpcLifecycleCommandSchema } from "#src/modules/npcs/domain/dto/UpdateNpcDto";
import type { RestoreNpcUseCase } from "#src/modules/npcs/useCase/RestoreNpcUseCase";

export class RestoreNpcController extends AbstractController {
  constructor(private readonly useCase: RestoreNpcUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestNpcItemParamsSchema.parse(request.params);
      const command = NpcLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
