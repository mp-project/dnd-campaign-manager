import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateNpcSchema } from "#src/modules/npcs/domain/dto/CreateNpcDto";
import { RequestNpcsParamsSchema } from "#src/modules/npcs/domain/dto/RequestNpcDto";
import type { CreateNpcUseCase } from "#src/modules/npcs/useCase/CreateNpcUseCase";

export class CreateNpcController extends AbstractController {
  constructor(private readonly useCase: CreateNpcUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestNpcsParamsSchema.parse(request.params);
      const command = CreateNpcSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
