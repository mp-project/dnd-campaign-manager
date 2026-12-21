import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseCampaignPictureDto } from "#src/modules/media/domain/dto/CampaignPictureDto";
import type { MediaService } from "#src/modules/media/service/MediaService";

/** The campaign's picture for its overview; the chosen file's id only for game master and editors. */
export class GetCampaignPictureUseCase {
  constructor(
    private readonly media: MediaService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, campaignId: string): Promise<ResponseCampaignPictureDto> {
    const access = await this.assets.access(context, campaignId);
    const link = (await this.media.campaignPictureLinks([campaignId])).get(campaignId) ?? null;

    return { mediaId: access.isFullView ? await this.media.campaignPictureId(campaignId) : (link?.mediaId ?? null), link };
  }
}
