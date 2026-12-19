import { inShownLanguage } from "#src/modules/media/domain/inShownLanguage";
import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ListAssetCoversDto, ResponseAssetCoverDto, ResponseAssetCoverListDto } from "#src/modules/media/domain/dto/AssetCoversDto";
import { MediaService } from "#src/modules/media/service/MediaService";

/**
 * The cover pictures (or maps) of a whole list of content in one request (catalog cards, dialogs,
 * the atlas). Assets
 * the viewer may not read and covers players don't see (not `WITH_ASSET`, unless the content is
 * their own) are left out instead of
 * failing the request; the answer doesn't say why. The picture itself comes through the media
 * links, which apply the rules of the file (players only get variants).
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
    const readable = await access.readableIds("READ", [...assets.values()]);
    const rows = inShownLanguage(
      await this.mediaService.repository.listCoversOfAssets(this.mediaService.db, [...readable], input.command.role),
    );

    const covers = new Map<string, ResponseAssetCoverDto>();
    for (const { assignment, file } of rows) {
      if (covers.has(assignment.assetId)) continue;
      // Authors see every picture of their own content (as in its media list); others only those for players.
      const asset = assets.get(assignment.assetId);
      const whole = access.isFullView || (asset !== undefined && access.isOwnAuthored(asset));
      if (!whole && assignment.visibility !== "WITH_ASSET") continue;
      covers.set(assignment.assetId, {
        assetId: assignment.assetId,
        mediaId: file.id,
        altText: assignment.altText,
        crop: assignment.crop,
      });
    }

    return { data: [...covers.values()] };
  }
}
