import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestChronicleEntryParamsSchema } from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import { DeleteChronicleEntrySchema } from "#src/modules/chronicle/domain/dto/UpdateChronicleEntryDto";
import type { DeleteChronicleEntryUseCase } from "#src/modules/chronicle/useCase/DeleteChronicleEntryUseCase";

export class DeleteChronicleEntryController extends AbstractController {
  constructor(private readonly useCase: DeleteChronicleEntryUseCase) {
    super();
  }

  handle = async (request: { params: unknown; query: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestChronicleEntryParamsSchema.parse(request.params);
      const { expectedVersion } = DeleteChronicleEntrySchema.parse(request.query);

      await this.useCase.execute(request.requestContext, { ...params, expectedVersion });

      return this.noContent();
    });
}
