import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetLinksService, ResponseAssetUsagesDto } from "#src/modules/asset-links/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { NpcsService } from "#src/modules/npcs/service/NpcsService";

/** Where the person is used: links and other modules' usages, as far as the viewer reads them. */
export class GetNpcUsagesUseCase {
  constructor(
    private readonly service: NpcsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; npcId: string }): Promise<ResponseAssetUsagesDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { asset } = await this.service.requireReadableNpc(access, input);

    return this.links.getUsages(access, asset.id);
  }
}
