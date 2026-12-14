import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { CreateChronicleEntrySchema } from "#src/modules/chronicle/domain/dto/CreateChronicleEntryDto";
import { RequestChronicleParamsSchema } from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import type { CreateChronicleEntryUseCase } from "#src/modules/chronicle/useCase/CreateChronicleEntryUseCase";

export class CreateChronicleEntryController extends AbstractController {
  constructor(private readonly useCase: CreateChronicleEntryUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestChronicleParamsSchema.parse(request.params);
      const command = CreateChronicleEntrySchema.parse(request.body);

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
