import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { MonsterBaseSchema } from "#src/modules/monsters/domain/dto/BaseMonsterDto";
import { monsters } from "#src/modules/monsters/domain/entities/MonstersTable";
import type { MonsterRow } from "#src/modules/monsters/domain/repository/MonstersRepository";

export const MONSTER_ENTITY_TYPE = "monster";

export const MONSTER_ACTIONS = actionNames(ACTION_EVENTS.monster);

/** Actions GMs may undo in the history of the monster's asset: changes that touch the asset. */
export const MONSTER_ASSET_ACTIONS: readonly string[] = [
  MONSTER_ACTIONS.update,
  MONSTER_ACTIONS.delete,
  MONSTER_ACTIONS.restore,
];

type TrackedMonsterDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a monster whose asset is archived. */
  assertChangeable(row: MonsterRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of monsters: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights; the stat block is its actor's.
 */
export function createTrackedMonster(deps: TrackedMonsterDeps) {
  return defineTrackedEntity({
    type: MONSTER_ENTITY_TYPE,
    table: monsters,
    baseSchema: MonsterBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<MonsterRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      challengeRating: field.value(),
      experiencePoints: field.value(),
      habitats: field.value(),
      epithet: field.value(),
      knowledge: field.value(),
      revealedSections: field.value(),
      // Long texts and lists, so fewer versions are kept.
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      loot: field.value({ history: "low" }),
      // Set by the import; nobody changes it.
      sourceRef: field.ignore(),
      // Set once when the monster is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
      actorId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedMonster = ReturnType<typeof createTrackedMonster>;
