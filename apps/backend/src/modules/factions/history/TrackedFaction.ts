import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { FactionBaseSchema } from "#src/modules/factions/domain/dto/BaseFactionDto";
import { factions } from "#src/modules/factions/domain/entities/FactionsTable";
import type { FactionRow } from "#src/modules/factions/domain/repository/FactionsRepository";

export const FACTION_ENTITY_TYPE = "faction";

export const FACTION_ACTIONS = actionNames(ACTION_EVENTS.faction);

/** Actions GMs may undo in the history of the faction's asset: changes that touch the asset. */
export const FACTION_ASSET_ACTIONS: readonly string[] = [
  FACTION_ACTIONS.update,
  FACTION_ACTIONS.delete,
  FACTION_ACTIONS.restore,
];

type TrackedFactionDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a faction whose asset is archived. */
  assertChangeable(row: FactionRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of factions: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights.
 */
export function createTrackedFaction(deps: TrackedFactionDeps) {
  return defineTrackedEntity({
    type: FACTION_ENTITY_TYPE,
    table: factions,
    baseSchema: FactionBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    // The secret and its reveal only make sense together.
    groups: [["secret", "secretRevealedAt"]],
    access: campaignHistoryAccess<FactionRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      type: field.value(),
      state: field.value(),
      seatLocationAssetId: field.value(),
      approxMembers: field.value(),
      epithet: field.value(),
      emblem: field.value(),
      motto: field.value(),
      // Long texts, so fewer versions are kept.
      goals: field.value({ history: "low" }),
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      secret: field.value({ history: "low" }),
      secretRevealedAt: field.value(),
      // Set once when the faction is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    validate: (next) => {
      if (next.secretRevealedAt !== null && next.secret === null) {
        throw new ValidationError("The faction is invalid", [
          { path: ["secretRevealed"], message: "There is no secret to reveal" },
        ]);
      }
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedFaction = ReturnType<typeof createTrackedFaction>;
