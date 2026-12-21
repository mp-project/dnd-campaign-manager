import { AbstractController } from "#core/http/controller/AbstractController";
import type { RequestContext } from "#core/http/requestContext";
import { RequestCampaignPictureParamsSchema } from "#src/modules/media/domain/dto/CampaignPictureDto";
import type { GetCampaignPictureUseCase } from "#src/modules/media/useCase/GetCampaignPictureUseCase";

export class GetCampaignPictureController extends AbstractController {
  constructor(private readonly useCase: GetCampaignPictureUseCase) {
    super();
  }

  handle = async (request: { params: unknown; requestContext: RequestContext }) =>
    this.execute(async () => {
      const { campaignId } = RequestCampaignPictureParamsSchema.parse(request.params);
      return this.ok(await this.useCase.execute(request.requestContext, campaignId));
    });
}
