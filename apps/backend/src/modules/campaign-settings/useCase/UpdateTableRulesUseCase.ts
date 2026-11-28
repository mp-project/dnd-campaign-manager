import type { AppDatabase } from "#core/db/pool";
import { VersionConflictError } from "#core/error/http/index";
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
import type { CampaignSettingsService } from "#src/modules/campaign-settings/service/CampaignSettingsService";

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
    const tracked = this.service.trackedSettings;
    // The first write creates the row, which no guard sees: check (and lock) the campaign here; the
    // history guard does it for every later change, undo and restore included.
    await this.service.campaigns.service.assertWritable(input.campaignId, scope.tx);
    const current = await this.service.repository.findByCampaign(scope.tx, input.campaignId);

    if (!current) {
      if (expectedVersion !== 0) {
        throw new VersionConflictError("Campaign settings version mismatch", { currentVersion: 0 });
      }

      const created = await scope
        .create(tracked, { campaignId: input.campaignId, tableRules: { ...tableRulesOf(undefined), ...parts } })
        .catch((error: unknown) => {
          // Another first change stored the settings meanwhile: this one was based on version 0.
          if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
            throw new VersionConflictError("Campaign settings version mismatch", undefined, { cause: error });
          }
          throw error;
        });

      return toCampaignSettingsResponse(input.campaignId, created);
    }

    const { row } = await scope.change(tracked, current.id, (stored) => ({
      set: { tableRules: { ...tableRulesOf(stored.tableRules), ...parts } },
      baseVersion: expectedVersion,
    }));

    return toCampaignSettingsResponse(input.campaignId, row);
  }
}
