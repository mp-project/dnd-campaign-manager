import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { MarketplaceSelectionDto } from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import {
  type ResponseMarketplaceSelectionDto,
  toMarketplaceSelectionResponse,
} from "#src/modules/marketplace/domain/dto/ResponseMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** What a content package of the chosen content would hold: what comes along, what stays official. */
export class PreviewMarketplaceSelectionUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: MarketplaceSelectionDto },
  ): Promise<ResponseMarketplaceSelectionDto> {
    const actorId = await this.campaigns.requireActorId(context);

    return toMarketplaceSelectionResponse(await this.service.selection(input.campaignId, actorId, input.command.assetIds));
  }
}
