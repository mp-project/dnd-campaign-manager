import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { CharacterBaseSchema } from "#src/modules/characters/domain/dto/BaseCharacterDto";
import { characters } from "#src/modules/characters/domain/entities/CharactersTable";
import type { CharacterRow } from "#src/modules/characters/domain/repository/CharactersRepository";

export const CHARACTER_ENTITY_TYPE = "character";

export const CHARACTER_ACTIONS = actionNames(ACTION_EVENTS.character);

/** Actions that also change the asset; they may be undone in its history as well. */
export const CHARACTER_ASSET_ACTIONS: readonly string[] = [
  CHARACTER_ACTIONS.update,
  CHARACTER_ACTIONS.delete,
  CHARACTER_ACTIONS.restore,
];

type TrackedCharacterDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Undoing and restoring must not change characters of archived assets either. */
  assertAssetChangeable(assetId: string, db: AppDatabase): Promise<void>;
};

/**
 * History rules of characters: game master and editors read and undo every change, the player a
 * character belongs to the changes of their own character, without the GM notes. Name, summary and
 * status are fields of the asset and follow its rights.
 */
export function createTrackedCharacter(deps: TrackedCharacterDeps) {
  return defineTrackedEntity({
    type: CHARACTER_ENTITY_TYPE,
    table: characters,
    baseSchema: CharacterBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    groups: [
      // The scores mean something else with another method.
      ["abilityMethod", "abilities"],
      // What a character is built of hangs together: a background's feat counts against the
      // feats, a class's level against the others'.
      ["species", "background", "classes", "feats"],
    ],
    access: campaignHistoryAccess<CharacterRow>({
      campaignId: (row) => row.campaignId,
      resolveRole: deps.resolveRole,
      ownedByPlayer: (row, actorId) => row.playerId === actorId,
      hiddenFromPlayers: ["gmNotes"],
    }),
    fields: {
      // Whose character it is: a right, so never undone or restored by the history.
      playerId: field.value({ revertible: false }),
      abilityMethod: field.value(),
      abilities: field.value(),
      species: field.value(),
      background: field.value(),
      classes: field.value(),
      feats: field.value(),
      overrides: field.value(),
      // Awards add up; undoing one takes back only its own amount.
      experience: field.counter({ min: 0, history: "high" }),
      milestoneLevel: field.value(),
      alignment: field.value(),
      age: field.value(),
      height: field.value(),
      weight: field.value(),
      // Long texts, so fewer versions are kept.
      appearance: field.value({ history: "low" }),
      personality: field.value({ history: "low" }),
      ideals: field.value({ history: "low" }),
      bonds: field.value({ history: "low" }),
      flaws: field.value({ history: "low" }),
      backstory: field.value({ history: "low" }),
      gmNotes: field.value({ history: "low" }),
      // Set once when the character is created.
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertAssetChangeable(next.assetId, db);
    },
  });
}

export type TrackedCharacter = ReturnType<typeof createTrackedCharacter>;
