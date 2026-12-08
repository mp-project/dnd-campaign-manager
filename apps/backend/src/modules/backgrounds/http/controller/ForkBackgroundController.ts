import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ForkBackgroundSchema } from "#src/modules/backgrounds/domain/dto/CreateBackgroundDto";
import { RequestCampaignBackgroundParamsSchema } from "#src/modules/backgrounds/domain/dto/RequestBackgroundDto";
import type { ForkBackgroundUseCase } from "#src/modules/backgrounds/useCase/ForkBackgroundUseCase";

export class ForkBackgroundController extends AbstractController {
  constructor(private readonly useCase: ForkBackgroundUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    body: unknown;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestCampaignBackgroundParamsSchema.parse(request.params);
      const command = ForkBackgroundSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
