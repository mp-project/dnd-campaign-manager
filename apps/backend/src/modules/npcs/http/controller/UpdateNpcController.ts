import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestNpcItemParamsSchema } from "#src/modules/npcs/domain/dto/RequestNpcDto";
import { UpdateNpcSchema } from "#src/modules/npcs/domain/dto/UpdateNpcDto";
import type { UpdateNpcUseCase } from "#src/modules/npcs/useCase/UpdateNpcUseCase";

export class UpdateNpcController extends AbstractController {
  constructor(private readonly useCase: UpdateNpcUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestNpcItemParamsSchema.parse(request.params);
      const command = UpdateNpcSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
