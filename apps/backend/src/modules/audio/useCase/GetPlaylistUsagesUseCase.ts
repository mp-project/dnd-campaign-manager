import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetLinksService, ResponseAssetUsagesDto } from "#src/modules/asset-links/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { AudioService } from "#src/modules/audio/service/AudioService";

/** Where the playlist is used: links and the fields of other modules naming it ("Kommt vor in"). */
export class GetPlaylistUsagesUseCase {
  constructor(
    private readonly service: AudioService,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; playlistId: string }): Promise<ResponseAssetUsagesDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { asset } = await this.service.requireReadablePlaylist(access, input);

    return this.links.getUsages(access, asset.id);
  }
}
