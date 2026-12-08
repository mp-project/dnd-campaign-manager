import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateFactionSchema } from "#src/modules/factions/domain/dto/CreateFactionDto";
import { RequestFactionsParamsSchema } from "#src/modules/factions/domain/dto/RequestFactionDto";
import type { CreateFactionUseCase } from "#src/modules/factions/useCase/CreateFactionUseCase";

export class CreateFactionController extends AbstractController {
  constructor(private readonly useCase: CreateFactionUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestFactionsParamsSchema.parse(request.params);
      const command = CreateFactionSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
