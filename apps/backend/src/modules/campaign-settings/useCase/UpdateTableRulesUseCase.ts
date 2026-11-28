import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseCampaignSettingsDto,
  toCampaignSettingsResponse,
} from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdateTableRulesDto } from "#src/modules/campaign-settings/domain/dto/UpdateTableRulesDto";
import { tableRulesOf } from "#src/modules/campaign-settings/domain/TableRules";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import { type CampaignSettingsService, sentParts } from "#src/modules/campaign-settings/service/CampaignSettingsService";

export type UpdateTableRulesInput = { campaignId: string; changes: UpdateTableRulesDto };

/**
 * The game master changes the table rules; unsent parts stay. The first change stores the settings
 * (`expectedVersion` 0), later ones need the current version (412 otherwise). An archived campaign
 * is read-only (409), also while it is being archived (the campaign is share-locked).
 */
export class UpdateTableRulesUseCase extends MutationUseCase<UpdateTableRulesInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateTableRules;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(
    context: RequestContext,
    input: UpdateTableRulesInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateTableRulesInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: (stored) => ({ tableRules: { ...tableRulesOf(stored?.tableRules), ...sentParts(parts) } }),
    });

    return toCampaignSettingsResponse(input.campaignId, row);
  }
}
