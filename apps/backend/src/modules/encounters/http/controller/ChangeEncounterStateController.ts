import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import { ChangeEncounterStateSchema } from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import type { ChangeEncounterStateUseCase } from "#src/modules/encounters/useCase/ChangeEncounterStateUseCase";

export class ChangeEncounterStateController extends AbstractController {
  constructor(private readonly useCase: ChangeEncounterStateUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);
      const command = ChangeEncounterStateSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
