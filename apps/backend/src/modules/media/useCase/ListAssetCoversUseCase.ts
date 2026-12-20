import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ListAssetCoversDto, ResponseAssetCoverListDto } from "#src/modules/media/domain/dto/AssetCoversDto";
import type { MediaService } from "#src/modules/media/service/MediaService";

/**
 * The cover pictures (or maps) of a whole list of content in one request (catalog cards, dialogs,
 * the atlas), with their links where asked for. What the viewer doesn't see is left out instead of
 * failing the request; the answer doesn't say why.
 */
export class ListAssetCoversUseCase {
  constructor(
    private readonly mediaService: MediaService,
    private readonly assetsService: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: ListAssetCoversDto },
  ): Promise<ResponseAssetCoverListDto> {
    const access = await this.assetsService.access(context, input.campaignId);
    const assets = await this.assetsService.findMany(input.command.assetIds);

    return { data: await this.mediaService.coversFor(access, [...assets.values()], input.command) };
  }
}
