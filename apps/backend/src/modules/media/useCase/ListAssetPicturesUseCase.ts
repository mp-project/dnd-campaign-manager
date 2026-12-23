import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ListAssetPicturesDto, ResponseAssetPictureListDto } from "#src/modules/media/domain/dto/AssetPicturesDto";
import type { MediaService } from "#src/modules/media/service/MediaService";

/**
 * All pictures of several pieces of content in one request (an overview's gallery, the pictures at
 * the game table). What the viewer doesn't see is left out without saying why.
 */
export class ListAssetPicturesUseCase {
  constructor(
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: ListAssetPicturesDto },
  ): Promise<ResponseAssetPictureListDto> {
    const access = await this.assetsService.access(context, input.campaignId);
    const assets = await this.assetsService.findMany(input.command.assetIds);
    const asked = input.command.assetIds.flatMap((id) => assets.get(id) ?? []);

    return { data: await this.mediaService.picturesFor(access, asked, input.command.variants) };
  }
}
