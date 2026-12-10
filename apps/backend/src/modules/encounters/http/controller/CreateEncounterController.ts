import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateEncounterSchema } from "#src/modules/encounters/domain/dto/CreateEncounterDto";
import { RequestEncountersParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import type { CreateEncounterUseCase } from "#src/modules/encounters/useCase/CreateEncounterUseCase";

export class CreateEncounterController extends AbstractController {
  constructor(private readonly useCase: CreateEncounterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestEncountersParamsSchema.parse(request.params);
      const command = CreateEncounterSchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { campaignId, command }));
    });
}
