import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignSettingsDto,
  toCampaignSettingsResponse,
} from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdatePartyDto } from "#src/modules/campaign-settings/domain/dto/UpdatePartyDto";
import { partyOf } from "#src/modules/campaign-settings/domain/Party";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import { type CampaignSettingsService, sentParts } from "#src/modules/campaign-settings/service/CampaignSettingsService";

type UpdatePartyInput = { campaignId: string; changes: UpdatePartyDto };

/**
 * The game master names the group encounters are planned for. Same versioning and archive rule as
 * the table rules; undone like them.
 */
export class UpdatePartyUseCase extends MutationUseCase<UpdatePartyInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateParty;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: UpdatePartyInput, db: AppDatabase): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdatePartyInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: (stored) => ({ party: { ...partyOf(stored?.party), ...sentParts(parts) } }),
    });

    return toCampaignSettingsResponse(input.campaignId, row);
  }
}
