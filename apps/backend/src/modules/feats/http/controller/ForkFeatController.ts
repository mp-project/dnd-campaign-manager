import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { ForkFeatSchema } from "#src/modules/feats/domain/dto/CreateFeatDto";
import { RequestCampaignFeatParamsSchema } from "#src/modules/feats/domain/dto/RequestFeatDto";
import type { ForkFeatUseCase } from "#src/modules/feats/useCase/ForkFeatUseCase";

export class ForkFeatController extends AbstractController {
  constructor(private readonly useCase: ForkFeatUseCase) {
    super();
  }

  handle = async (request: {
    params: unknown;
    body: unknown;
    requestContext: RequestContext;
  }) =>
    this.execute(async () => {
      const params = RequestCampaignFeatParamsSchema.parse(request.params);
      const command = ForkFeatSchema.parse(request.body ?? {});

      return this.created(await this.useCase.execute(request.requestContext, { ...params, command }));
    });
}
