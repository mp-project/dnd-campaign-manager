import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { toCampaignImportResponse } from "#src/modules/import-export/index";
import type { CopyFromLibraryDto, ResponseLibraryCopyDto } from "#src/modules/marketplace/domain/dto/LibraryCopyDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Copies content of the actor's library into the campaign, linked for updates (`copyFromLibrary`). */
export class CopyFromLibraryUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; command: CopyFromLibraryDto }): Promise<ResponseLibraryCopyDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const result = await this.service.copyFromLibrary({ actorId, campaignId: input.campaignId, ...input.command, now: new Date() });

    return { status: result.status, packageId: result.packageId, import: result.started ? toCampaignImportResponse(result.started) : null };
  }
}
