import { isSysAdminRole } from "#core/permissions/roles";
import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Deletes an own package or library entry for good; others' packages are 404. */
export class DeleteMarketplacePackageUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { packageId: string }): Promise<void> {
    const actorId = await this.campaigns.requireActorId(context);

    await this.service.delete(input.packageId, actorId, isSysAdminRole(context.systemRole));
  }
}
