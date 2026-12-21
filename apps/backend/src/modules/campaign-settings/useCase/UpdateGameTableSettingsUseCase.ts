import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseCampaignSettingsDto } from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdateGameTableSettingsDto } from "#src/modules/campaign-settings/domain/dto/UpdateGameTableSettingsDto";
import { gameTableSettingsOf } from "#src/modules/campaign-settings/domain/GameTableSettings";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import { type CampaignSettingsService, sentParts } from "#src/modules/campaign-settings/service/CampaignSettingsService";

type UpdateGameTableSettingsInput = { campaignId: string; changes: UpdateGameTableSettingsDto };

/**
 * The game master chooses how the game table shows the running session. Same
 * versioning and archive rule as the table rules; undone like them.
 */
export class UpdateGameTableSettingsUseCase extends MutationUseCase<UpdateGameTableSettingsInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateGameTable;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(
    context: RequestContext,
    input: UpdateGameTableSettingsInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateGameTableSettingsInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: (stored) => ({ gameTable: { ...gameTableSettingsOf(stored?.gameTable), ...sentParts(parts) } }),
    });

    return this.service.respond(input.campaignId, row, scope.tx);
  }
}
