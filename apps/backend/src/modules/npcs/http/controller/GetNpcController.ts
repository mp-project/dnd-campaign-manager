import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestNpcItemParamsSchema } from "#src/modules/npcs/domain/dto/RequestNpcDto";
import type { GetNpcUseCase } from "#src/modules/npcs/useCase/GetNpcUseCase";

export class GetNpcController extends AbstractController {
  constructor(private readonly useCase: GetNpcUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestNpcItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
