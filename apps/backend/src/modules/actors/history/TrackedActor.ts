import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { STAT_BLOCK_PARTS, StatBlockSchema } from "#src/modules/actors/domain/dto/StatBlockDto";
import { actors } from "#src/modules/actors/domain/entities/ActorsTable";
import type { ActorRow } from "#src/modules/actors/domain/repository/ActorsRepository";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";

export const ACTOR_ENTITY_TYPE = "actor";

/** The parts of a stat block form one unit: a change of one by somebody else meets the others' base version. */
export const STAT_BLOCK_GROUP: readonly string[] = STAT_BLOCK_PARTS;

type TrackedActorDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a stat block whose asset is archived. */
  assertChangeable(row: ActorRow, db: AppDatabase): Promise<void>;
};

/**
 * History rules of stat blocks. They hang off the asset of the content they belong to (a monster
 * now), so the content's history shows them and GMs undo them there. GMs and editors change them,
 * so only they read the history.
 */
export function createTrackedActor(deps: TrackedActorDeps) {
  return defineTrackedEntity({
    type: ACTOR_ENTITY_TYPE,
    table: actors,
    baseSchema: StatBlockSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    groups: [STAT_BLOCK_GROUP],
    access: campaignHistoryAccess<ActorRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      size: field.value(),
      creatureType: field.value(),
      creatureSubtype: field.value(),
      alignment: field.value(),
      // Lists and nested values, so fewer versions are kept.
      abilities: field.value({ history: "low" }),
      skills: field.value({ history: "low" }),
      speeds: field.value({ history: "low" }),
      senses: field.value({ history: "low" }),
      languages: field.value({ history: "low" }),
      defenses: field.value({ history: "low" }),
      combat: field.value({ history: "low" }),
      traits: field.value({ history: "low" }),
      // Set once when the stat block is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    // Undo and restore write old parts back: they must still be a stat block.
    validate: (next) => {
      const parsed = StatBlockSchema.safeParse(Object.fromEntries(STAT_BLOCK_PARTS.map((part) => [part, next[part]])));

      if (!parsed.success) {
        throw new ValidationError(
          "The stat block is invalid",
          parsed.error.issues.map((issue) => ({ path: ["statBlock", ...issue.path.map(String)], message: issue.message })),
        );
      }
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedActor = ReturnType<typeof createTrackedActor>;
