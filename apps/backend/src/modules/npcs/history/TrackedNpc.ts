import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { AppDatabase } from "#core/db/pool";
import { ValidationError } from "#core/error/http/index";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { NpcBaseSchema } from "#src/modules/npcs/domain/dto/BaseNpcDto";
import { npcs } from "#src/modules/npcs/domain/entities/NpcsTable";
import type { NpcRow } from "#src/modules/npcs/domain/repository/NpcsRepository";

export const NPC_ENTITY_TYPE = "npc";

export const NPC_ACTIONS = actionNames(ACTION_EVENTS.npc);

/** Actions GMs may undo in the history of the person's asset: changes that touch the asset. */
export const NPC_ASSET_ACTIONS: readonly string[] = [NPC_ACTIONS.update, NPC_ACTIONS.delete, NPC_ACTIONS.restore];

type TrackedNpcDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to a person whose asset is archived. The species is checked at the end of the action. */
  assertChangeable(row: NpcRow, db: AppDatabase): Promise<void>;
};

/** Rules across the fields of one person, on the merged state. */
function validateNpc(next: NpcRow): void {
  const issues: { path: string[]; message: string }[] = [];

  if (next.speciesAssetId !== null && next.speciesText !== null) {
    issues.push({ path: ["speciesText"], message: "Either a species or a species text" });
  }

  if (next.secretRevealedAt !== null && next.secret === null) {
    issues.push({ path: ["secretRevealed"], message: "There is no secret to reveal" });
  }

  if (issues.length > 0) {
    throw new ValidationError("The person is invalid", issues);
  }
}

/**
 * History rules of persons: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset and follow its rights; the stat block is its actor's.
 */
export function createTrackedNpc(deps: TrackedNpcDeps) {
  return defineTrackedEntity({
    type: NPC_ENTITY_TYPE,
    table: npcs,
    baseSchema: NpcBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    // A species is one or the other, and the secret and its reveal only make sense together.
    groups: [
      ["speciesAssetId", "speciesText"],
      ["secret", "secretRevealedAt"],
    ],
    access: campaignHistoryAccess<NpcRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
    }),
    fields: {
      role: field.value(),
      roleLabel: field.value(),
      attitude: field.value(),
      lifeStatus: field.value(),
      speciesAssetId: field.value(),
      speciesText: field.value(),
      locationAssetId: field.value(),
      epithet: field.value(),
      appearance: field.value(),
      voice: field.value(),
      // Long texts, so fewer versions are kept.
      description: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      secret: field.value({ history: "low" }),
      secretRevealedAt: field.value(),
      level: field.value(),
      // Set once when the person is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    validate: (next) => {
      validateNpc(next);
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next, db);
    },
  });
}

export type TrackedNpc = ReturnType<typeof createTrackedNpc>;
