import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseCampaignSettingsDto } from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import type { UpdateContentFilterDto } from "#src/modules/campaign-settings/domain/dto/UpdateContentFilterDto";
import { CAMPAIGN_SETTINGS_ACTIONS } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";
import type { CampaignSettingsService } from "#src/modules/campaign-settings/service/CampaignSettingsService";

type UpdateContentFilterInput = { campaignId: string; changes: UpdateContentFilterDto };

/**
 * The game master chooses the language content lists and pickers start with. Same
 * versioning and archive rule as the table rules; undone like them.
 */
export class UpdateContentFilterUseCase extends MutationUseCase<UpdateContentFilterInput, ResponseCampaignSettingsDto> {
  protected readonly action = CAMPAIGN_SETTINGS_ACTIONS.updateContentFilter;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignSettingsService,
  ) {
    super(history);
  }

  protected async authorize(
    context: RequestContext,
    input: UpdateContentFilterInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    // Whether the campaign is archived is the history guard's (on every path, with a lock).
    await this.service.campaigns.service.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateContentFilterInput) {
    const { expectedVersion, ...parts } = input.changes;
    const row = await this.service.writeSection(scope, {
      campaignId: input.campaignId,
      expectedVersion,
      section: () => ({ contentFilter: parts }),
    });

    return this.service.respond(input.campaignId, row, scope.tx);
  }
}
