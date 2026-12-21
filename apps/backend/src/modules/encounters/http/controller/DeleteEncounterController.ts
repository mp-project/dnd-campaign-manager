import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import { EncounterLifecycleCommandSchema } from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import type { DeleteEncounterUseCase } from "#src/modules/encounters/useCase/DeleteEncounterUseCase";

export class DeleteEncounterController extends AbstractController {
  constructor(private readonly useCase: DeleteEncounterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);
      const command = EncounterLifecycleCommandSchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
