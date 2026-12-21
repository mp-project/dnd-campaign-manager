import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import {
  campaignSettings,
  type CampaignSettingsRow,
} from "#src/modules/campaign-settings/domain/entities/CampaignSettingsTable";

export const CAMPAIGN_SETTINGS_ENTITY_TYPE = "campaignSettings";

export const CAMPAIGN_SETTINGS_ACTIONS = actionNames(ACTION_EVENTS.campaignSettings);

/**
 * History of a campaign's settings: only the game master changes them, so only the game master
 * (and administrators) read and undo it, like the campaign's own settings. Nothing changes while
 * the campaign is archived, on any path.
 */
export function createTrackedCampaignSettings(deps: {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** 409 while the campaign is archived; share-locks it (see `CampaignsService.assertWritable`). */
  assertCampaignWritable(campaignId: string, db: AppDatabase): Promise<void>;
}) {
  return defineTrackedEntity({
    type: CAMPAIGN_SETTINGS_ENTITY_TYPE,
    table: campaignSettings,
    campaignId: (row) => row.campaignId,
    access: campaignHistoryAccess<CampaignSettingsRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
      editRoles: ["OWNER"],
    }),
    fields: {
      tableRules: field.value(),
      // Rights, so never undone or restored by the history.
      playerRights: field.value({ revertible: false }),
      units: field.value(),
      contentFilter: field.value({ addedLater: true }),
      reputation: field.value(),
      party: field.value(),
      progression: field.value(),
      gameTable: field.value({ addedLater: true }),
      // Set once when the settings are first stored.
      campaignId: field.ignore(),
    },
    // Every write, also undoing and restoring: an archived campaign is read-only.
    guard: async (next, _current, db) => {
      await deps.assertCampaignWritable(next.campaignId, db);
    },
  });
}
