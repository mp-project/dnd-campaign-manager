import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignDto,
  toCampaignResponse,
} from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

export class GetCampaignByIdUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {}

  async execute(context: RequestContext, campaignId: string): Promise<ResponseCampaignDto> {
    const actorId = await this.campaignsService.requireActorId(context);
    const { campaign, membership } = await this.campaignsService.loadReadableCampaign(
      context,
      actorId,
      campaignId,
    );

    const readOnly = (await this.planLimits.readOnlyStates([campaign])).get(campaign.id) ?? null;

    return toCampaignResponse({
      ...this.campaignsService.buildAggregate(context, campaign, membership),
      readOnly,
    });
  }
}
