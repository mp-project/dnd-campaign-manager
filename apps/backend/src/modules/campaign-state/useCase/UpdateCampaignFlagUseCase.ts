import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignFlagDto,
  toCampaignFlagResponse,
} from "#src/modules/campaign-state/domain/dto/ResponseCampaignFlagDto";
import type { UpdateCampaignFlagDto } from "#src/modules/campaign-state/domain/dto/UpdateCampaignFlagDto";
import { CAMPAIGN_FLAG_ACTIONS } from "#src/modules/campaign-state/history/TrackedCampaignFlag";
import type { CampaignStateService } from "#src/modules/campaign-state/service/CampaignStateService";

type UpdateCampaignFlagInput = { campaignId: string; flagId: string; command: UpdateCampaignFlagDto };

/** Renames, describes, sets or unsets a story flag at the version the client saw. */
export class UpdateCampaignFlagUseCase extends MutationUseCase<UpdateCampaignFlagInput, ResponseCampaignFlagDto> {
  protected readonly action = CAMPAIGN_FLAG_ACTIONS.update;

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

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateCampaignFlagInput) {
    return toCampaignFlagResponse(await this.service.updateFlag(scope, input));
  }
}
