import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignFlagListDto,
  toCampaignFlagResponse,
} from "#src/modules/campaign-state/domain/dto/ResponseCampaignFlagDto";
import type { CampaignStateService } from "#src/modules/campaign-state/service/CampaignStateService";

/** Every story flag of the campaign by name (the route lets only game masters and editors in). */
export class ListCampaignFlagsUseCase {
  constructor(private readonly service: CampaignStateService) {}

  async execute(_context: RequestContext, input: { campaignId: string }): Promise<ResponseCampaignFlagListDto> {
    return { data: (await this.service.listFlags(input.campaignId)).map(toCampaignFlagResponse) };
  }
}
