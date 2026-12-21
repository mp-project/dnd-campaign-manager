import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignPictureParamsSchema, SetCampaignPictureSchema } from "#src/modules/media/domain/dto/CampaignPictureDto";
import type { SetCampaignPictureUseCase } from "#src/modules/media/useCase/SetCampaignPictureUseCase";

export class SetCampaignPictureController extends AbstractController {
  constructor(private readonly useCase: SetCampaignPictureUseCase) {
    super();
  }

  handle = async (request: { params: unknown; body: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignPictureParamsSchema.parse(request.params);
      await this.useCase.execute(request.requestContext, campaignId, SetCampaignPictureSchema.parse(request.body));
      return this.noContent();
    });
}
