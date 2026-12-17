import { isSysAdminRole } from "#core/permissions/roles";
import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Takes an own package out of the marketplace; others' packages are 404. */
export class WithdrawMarketplacePackageUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { packageId: string }): Promise<void> {
    const actorId = await this.campaigns.requireActorId(context);

    await this.service.withdraw(input.packageId, actorId, new Date(), isSysAdminRole(context.systemRole));
  }
}
