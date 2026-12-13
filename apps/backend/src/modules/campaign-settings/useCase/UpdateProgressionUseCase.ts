import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignSettingsDto,
  toCampaignSettingsResponse,
} from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdateProgressionDto } from "#src/modules/campaign-settings/domain/dto/UpdateProgressionDto";
import { progressionOf } from "#src/modules/campaign-settings/domain/Progression";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import { type CampaignSettingsService, sentParts } from "#src/modules/campaign-settings/service/CampaignSettingsService";

type UpdateProgressionInput = { campaignId: string; changes: UpdateProgressionDto };

/**
 * The game master decides how characters advance (experience or milestones, rolled hit points). Same versioning and archive rule as
 * the table rules; undone like them.
 */
export class UpdateProgressionUseCase extends MutationUseCase<UpdateProgressionInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateProgression;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: UpdateProgressionInput, db: AppDatabase): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateProgressionInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: (stored) => ({ progression: { ...progressionOf(stored?.progression), ...sentParts(parts) } }),
    });

    return toCampaignSettingsResponse(input.campaignId, row);
  }
}
