import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignSettingsDto,
  toCampaignSettingsResponse,
} from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdateReputationSettingsDto } from "#src/modules/campaign-settings/domain/dto/UpdateReputationSettingsDto";
import { reputationSettingsOf } from "#src/modules/campaign-settings/domain/ReputationSettings";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import { type CampaignSettingsService, sentParts } from "#src/modules/campaign-settings/service/CampaignSettingsService";

type UpdateReputationSettingsInput = { campaignId: string; changes: UpdateReputationSettingsDto };

/**
 * The game master switches the group's reputation on or off. Same versioning and archive rule as
 * the table rules; undone like them. Accounts stay stored while it is off.
 */
export class UpdateReputationSettingsUseCase extends MutationUseCase<UpdateReputationSettingsInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateReputation;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(
    context: RequestContext,
    input: UpdateReputationSettingsInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateReputationSettingsInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: (stored) => ({ reputation: { ...reputationSettingsOf(stored?.reputation), ...sentParts(parts) } }),
    });

    return toCampaignSettingsResponse(input.campaignId, row);
  }
}
