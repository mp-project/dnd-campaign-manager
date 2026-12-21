import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import type { GetEncounterUseCase } from "#src/modules/encounters/useCase/GetEncounterUseCase";

export class GetEncounterController extends AbstractController {
  constructor(private readonly useCase: GetEncounterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
