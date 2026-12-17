import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/index";
import type { SaveToLibraryDto } from "#src/modules/marketplace/domain/dto/LibraryCopyDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Copies content of the campaign into the actor's library: an import there (`saveToLibrary`). */
export class SaveToLibraryUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; command: SaveToLibraryDto }): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);

    return toCampaignImportResponse(
      await this.service.saveToLibrary({ actorId, campaignId: input.campaignId, assetIds: input.command.assetIds, now: new Date() }),
    );
  }
}
