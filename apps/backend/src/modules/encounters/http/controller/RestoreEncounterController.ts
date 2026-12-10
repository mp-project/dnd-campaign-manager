import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import { EncounterLifecycleCommandSchema } from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import type { RestoreEncounterUseCase } from "#src/modules/encounters/useCase/RestoreEncounterUseCase";

export class RestoreEncounterController extends AbstractController {
  constructor(private readonly useCase: RestoreEncounterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);
      const command = EncounterLifecycleCommandSchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
