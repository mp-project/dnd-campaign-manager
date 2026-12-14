import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestChronicleEntryParamsSchema } from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import { UpdateChronicleEntrySchema } from "#src/modules/chronicle/domain/dto/UpdateChronicleEntryDto";
import type { UpdateChronicleEntryUseCase } from "#src/modules/chronicle/useCase/UpdateChronicleEntryUseCase";

export class UpdateChronicleEntryController extends AbstractController {
  constructor(private readonly useCase: UpdateChronicleEntryUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const params = RequestChronicleEntryParamsSchema.parse(request.params);
      const command = UpdateChronicleEntrySchema.parse(request.body);

      return this.ok(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
