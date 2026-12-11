import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetLinksService, ResponseAssetUsagesDto } from "#src/modules/asset-links/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Where the scene is used: links and other modules' usages. */
export class GetStorylineSectionUsagesUseCase {
  constructor(
    private readonly service: StorylinesService,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; storylineId: string; sectionId: string }): Promise<ResponseAssetUsagesDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { asset } = await this.service.requireReadableSection(access, input);

    return this.links.getUsages(access, asset.id);
  }
}
