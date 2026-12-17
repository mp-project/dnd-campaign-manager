import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ResponseMyCampaignPicturesDto } from "#src/modules/media/domain/dto/CampaignPictureDto";
import type { MediaService } from "#src/modules/media/service/MediaService";

/** The pictures of the viewer's active campaigns (dashboard cards) that are ready to show. */
export class ListMyCampaignPicturesUseCase {
  constructor(
    private readonly media: MediaService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext): Promise<ResponseMyCampaignPicturesDto> {
    if (!context.actorId) return { data: [] };
    const campaignIds = (await this.campaigns.listMembershipsOf(context.actorId)).map((campaign) => campaign.id);
    const links = await this.media.campaignPictureLinks(campaignIds);

    return { data: [...links].map(([campaignId, link]) => ({ campaignId, link })) };
  }
}
