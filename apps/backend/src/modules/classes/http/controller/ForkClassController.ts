import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ForkClassSchema } from "#src/modules/classes/domain/dto/CreateClassDto";
import { RequestCampaignClassParamsSchema } from "#src/modules/classes/domain/dto/RequestClassDto";
import type { ForkClassUseCase } from "#src/modules/classes/useCase/ForkClassUseCase";

export class ForkClassController extends AbstractController {
  constructor(private readonly useCase: ForkClassUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    body: unknown;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestCampaignClassParamsSchema.parse(request.params);
      const command = ForkClassSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
