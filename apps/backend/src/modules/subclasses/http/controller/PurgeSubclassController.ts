import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignSubclassParamsSchema } from "#src/modules/subclasses/domain/dto/RequestSubclassDto";
import { SubclassLifecycleCommandSchema } from "#src/modules/subclasses/domain/dto/UpdateSubclassDto";
import type { PurgeSubclassUseCase } from "#src/modules/subclasses/useCase/PurgeSubclassUseCase";

export class PurgeSubclassController extends AbstractController {
  constructor(private readonly useCase: PurgeSubclassUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const path = RequestCampaignSubclassParamsSchema.parse(request.params);
      const command = SubclassLifecycleCommandSchema.parse(request.body);

      await this.useCase.execute(request.requestContext, { ...path, command });

      return this.noContent();
    });
}
