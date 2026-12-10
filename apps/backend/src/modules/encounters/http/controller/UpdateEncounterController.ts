import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import { UpdateEncounterSchema } from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import type { UpdateEncounterUseCase } from "#src/modules/encounters/useCase/UpdateEncounterUseCase";

export class UpdateEncounterController extends AbstractController {
  constructor(private readonly useCase: UpdateEncounterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);
      const command = UpdateEncounterSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
