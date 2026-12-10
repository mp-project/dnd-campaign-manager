import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { DuplicateEncounterSchema } from "#src/modules/encounters/domain/dto/CreateEncounterDto";
import { RequestEncounterItemParamsSchema } from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import type { DuplicateEncounterUseCase } from "#src/modules/encounters/useCase/DuplicateEncounterUseCase";

export class DuplicateEncounterController extends AbstractController {
  constructor(private readonly useCase: DuplicateEncounterUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestEncounterItemParamsSchema.parse(request.params);
      const command = DuplicateEncounterSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
