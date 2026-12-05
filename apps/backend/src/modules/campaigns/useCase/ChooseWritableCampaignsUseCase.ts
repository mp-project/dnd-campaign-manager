import type { RequestContext } from "#core/http/requestContext";
import type {
  ChooseWritableCampaignsDto,
  ResponseWritableCampaignsDto,
} from "#src/modules/campaigns/domain/dto/WritableCampaignsDto";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import type { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

/**
 * The owner picks which own active campaigns stay writable while owning more than the plan allows;
 * only the owner's own campaigns, at most the limit. Answers the new state.
 */
export class ChooseWritableCampaignsUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {}

  async execute(context: RequestContext, input: ChooseWritableCampaignsDto): Promise<ResponseWritableCampaignsDto> {
    const ownerUserId = await this.campaignsService.requireActorId(context);

    await this.planLimits.chooseKept(ownerUserId, input.campaignIds);

    return this.planLimits.listActive(ownerUserId);
  }
}
