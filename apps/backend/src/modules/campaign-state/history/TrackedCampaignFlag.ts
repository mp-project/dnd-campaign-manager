import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { CampaignFlagBaseSchema } from "#src/modules/campaign-state/domain/dto/BaseCampaignFlagDto";
import { campaignFlags, type CampaignFlagRow } from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";

export const CAMPAIGN_FLAG_ENTITY_TYPE = "campaignFlag";

export const CAMPAIGN_FLAG_ACTIONS = actionNames(ACTION_EVENTS.campaignFlag);

/**
 * History of a story flag, its own (no asset): game masters and editors change flags, so only they
 * read and undo it (restoring a version is the game master's). Nothing changes while the campaign
 * is archived, on any path.
 */
export function createTrackedCampaignFlag(deps: {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** 409 while the campaign is archived; share-locks it (see `CampaignsService.assertWritable`). */
  assertCampaignWritable(campaignId: string, db: AppDatabase): Promise<void>;
}) {
  return defineTrackedEntity({
    type: CAMPAIGN_FLAG_ENTITY_TYPE,
    table: campaignFlags,
    baseSchema: CampaignFlagBaseSchema,
    campaignId: (row) => row.campaignId,
    access: campaignHistoryAccess<CampaignFlagRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    // Whether the flag is set and since when only make sense together.
    groups: [["isSet", "setAt"]],
    fields: {
      name: field.value(),
      description: field.value(),
      isSet: field.value(),
      setAt: field.value(),
      // Set once when the flag is created.
      campaignId: field.ignore(),
    },
    validate: (next) => {
      if (next.isSet !== (next.setAt !== null)) {
        throw new ValidationError("The flag is invalid", [
          { path: ["setAt"], message: "A set flag says since when, an unset one doesn't" },
        ]);
      }
    },
    // Every write, also undoing and restoring: an archived campaign is read-only.
    guard: async (next, _current, db) => {
      await deps.assertCampaignWritable(next.campaignId, db);
    },
  });
}

export type TrackedCampaignFlag = ReturnType<typeof createTrackedCampaignFlag>;
