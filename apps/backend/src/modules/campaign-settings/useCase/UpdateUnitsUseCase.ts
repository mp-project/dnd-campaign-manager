import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignSettingsDto,
  toCampaignSettingsResponse,
} from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdateUnitsDto } from "#src/modules/campaign-settings/domain/dto/UpdateUnitsDto";
import { unitsOf } from "#src/modules/campaign-settings/domain/Units";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import { type CampaignSettingsService, sentParts } from "#src/modules/campaign-settings/service/CampaignSettingsService";

type UpdateUnitsInput = { campaignId: string; changes: UpdateUnitsDto };

/**
 * The game master chooses the units distances are shown in (only the sent ones change). Same
 * versioning and archive rule as the table rules; undone like them.
 */
export class UpdateUnitsUseCase extends MutationUseCase<UpdateUnitsInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateUnits;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(
    context: RequestContext,
    input: UpdateUnitsInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateUnitsInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: (stored) => ({ units: { ...unitsOf(stored?.units), ...sentParts(parts) } }),
    });

    return toCampaignSettingsResponse(input.campaignId, row);
  }
}
