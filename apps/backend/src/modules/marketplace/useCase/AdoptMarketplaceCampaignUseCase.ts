import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/index";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/**
 * Adopts a campaign package as a new campaign of the account: an import of a whole campaign,
 * checked by the worker and confirmed (name, ruleset) through `/me/campaign-imports`.
 */
export class AdoptMarketplaceCampaignUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { packageId: string }): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const row = await this.service.adopt({ packageId: input.packageId, actorId, campaignId: null, now: new Date() });

    return toCampaignImportResponse(row);
  }
}
