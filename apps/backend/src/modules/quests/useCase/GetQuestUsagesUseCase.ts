import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetLinksService, ResponseAssetUsagesDto } from "#src/modules/asset-links/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { QuestsService } from "#src/modules/quests/service/QuestsService";

/** Where the quest is used: links and other modules' usages, as far as the viewer reads them. */
export class GetQuestUsagesUseCase {
  constructor(
    private readonly service: QuestsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; questId: string }): Promise<ResponseAssetUsagesDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { asset } = await this.service.requireReadableQuest(access, input);

    return this.links.getUsages(access, asset.id);
  }
}
