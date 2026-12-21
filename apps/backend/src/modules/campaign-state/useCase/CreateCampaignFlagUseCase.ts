import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { CreateCampaignFlagDto } from "#src/modules/campaign-state/domain/dto/CreateCampaignFlagDto";
import {
  type ResponseCampaignFlagDto,
  toCampaignFlagResponse,
} from "#src/modules/campaign-state/domain/dto/ResponseCampaignFlagDto";
import { CAMPAIGN_FLAG_ACTIONS } from "#src/modules/campaign-state/history/TrackedCampaignFlag";
import type { CampaignStateService } from "#src/modules/campaign-state/service/CampaignStateService";

type CreateCampaignFlagInput = { campaignId: string; command: CreateCampaignFlagDto };

/** A new story flag; its name must be free in the campaign. */
export class CreateCampaignFlagUseCase extends MutationUseCase<CreateCampaignFlagInput, ResponseCampaignFlagDto> {
  protected readonly action = CAMPAIGN_FLAG_ACTIONS.create;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignStateService,
  ) {
    super(history);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: CreateCampaignFlagInput) {
    return toCampaignFlagResponse(await this.service.createFlag(scope, input.campaignId, input.command));
  }
}
