import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import type { GetEncounterUsagesUseCase } from "#src/modules/encounters/useCase/GetEncounterUsagesUseCase";

export class GetEncounterUsagesController extends AbstractController {
  constructor(private readonly useCase: GetEncounterUsagesUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, params));
    });
}
