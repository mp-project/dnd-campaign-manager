import type { RequestContext } from "#core/http/requestContext";
import type { ResponseWritableCampaignsDto } from "#src/modules/campaigns/domain/dto/WritableCampaignsDto";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import type { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

/** The actor's own active campaigns and which of them are read-only over the plan's limit. */
export class ListWritableCampaignsUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {}

  async execute(context: RequestContext): Promise<ResponseWritableCampaignsDto> {
    return this.planLimits.listActive(await this.campaignsService.requireActorId(context));
  }
}
