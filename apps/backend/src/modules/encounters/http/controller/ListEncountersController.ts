import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import {
  RequestEncountersParamsSchema,
  RequestEncountersQuerySchema,
} from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import type { ListEncountersUseCase } from "#src/modules/encounters/useCase/ListEncountersUseCase";

export class ListEncountersController extends AbstractController {
  constructor(private readonly useCase: ListEncountersUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestEncountersParamsSchema.parse(request.params);
      const query = RequestEncountersQuerySchema.parse(request.query);

      return this.ok(await this.useCase.execute(request.requestContext, { campaignId, query }));
    });
}
