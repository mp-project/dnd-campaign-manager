import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignSubclassParamsSchema } from "#src/modules/subclasses/domain/dto/RequestSubclassDto";
import type { ValidateSubclassUseCase } from "#src/modules/subclasses/useCase/ValidateSubclassUseCase";

export class ValidateSubclassController extends AbstractController {
  constructor(private readonly useCase: ValidateSubclassUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId, subclassId } = RequestCampaignSubclassParamsSchema.parse(request.params);

      return this.ok(await this.useCase.execute(request.requestContext, {
        campaignId: campaignId ?? null,
        subclassId,
      }));
    });
}
