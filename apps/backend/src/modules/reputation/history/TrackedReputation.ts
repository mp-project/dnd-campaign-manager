import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { reputationAccounts, reputationEntries } from "#src/modules/reputation/domain/entities/ReputationTable";
import type { ReputationAccountRow, ReputationEntryRow } from "#src/modules/reputation/domain/repository/ReputationRepository";

export const REPUTATION_ACCOUNT_ENTITY_TYPE = "reputationAccount";
export const REPUTATION_ENTRY_ENTITY_TYPE = "reputationEntry";

export const REPUTATION_ACTIONS = actionNames(ACTION_EVENTS.reputation);

type TrackedReputationDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
};

/**
 * History of an account: only that it was opened, in the history of its subject's asset. Nothing in
 * it changes afterwards and nothing is undone (an account that was only created can't be).
 */
export function createTrackedReputationAccount(deps: TrackedReputationDeps) {
  return defineTrackedEntity({
    type: REPUTATION_ACCOUNT_ENTITY_TYPE,
    table: reputationAccounts,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.subjectAssetId }),
    access: campaignHistoryAccess<ReputationAccountRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      // Shown once, when the account is opened.
      subjectAssetId: field.value({ revertible: false }),
      campaignId: field.ignore(),
    },
  });
}

/**
 * History of the changes of an account: each entry is written once and never changed; taking one
 * back is a new entry (decision of 09.12.), so the history shows them and undoes none.
 */
export function createTrackedReputationEntry(deps: TrackedReputationDeps) {
  return defineTrackedEntity({
    type: REPUTATION_ENTRY_ENTITY_TYPE,
    table: reputationEntries,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.subjectAssetId }),
    access: campaignHistoryAccess<ReputationEntryRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      delta: field.value({ revertible: false }),
      pointsAfter: field.value({ revertible: false }),
      source: field.value({ revertible: false }),
      note: field.value({ revertible: false }),
      reversesEntryId: field.value({ revertible: false }),
      causedByEntryId: field.value({ revertible: false }),
      sourceAssetId: field.value({ revertible: false }),
      sourceKey: field.value({ revertible: false }),
      campaignId: field.ignore(),
      accountId: field.ignore(),
      subjectAssetId: field.ignore(),
      sequence: field.ignore(),
    },
  });
}

