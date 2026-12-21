import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";
import { CURRENCIES } from "#core/rules/vocabulary";
import { EXHAUSTION_MAX, storedStateOf, type StoredCharacterState } from "#src/modules/characters/domain/CharacterState";
import type { CharacterStateRepository } from "#src/modules/characters/domain/repository/CharacterStateRepository";
import type { CampaignPartRefs, ImportExportModuleDependencies } from "#src/modules/import-export/index";

const spent = z.number().int().min(0);

const CharacterStateRecordSchema = z.strictObject({
  characterId: z.uuid(),
  state: z
    .strictObject({
      hitPointLoss: spent.describe("Hit points lost below the maximum, not the current ones"),
      tempHitPoints: spent,
      hitDiceSpent: z.record(z.string(), spent).describe("Spent hit dice per die, e.g. `d8`"),
      deathSaves: z.strictObject({ successes: spent.max(3), failures: spent.max(3), stable: z.boolean() }),
      conditions: z.array(z.string()).describe("E.g. `PRONE`, `POISONED`"),
      exhaustion: spent.max(EXHAUSTION_MAX),
      inspiration: z.boolean(),
      resourcesSpent: z.record(z.string(), spent).describe("Spent uses per resource, as `<id of the feature>:<key of the resource>`"),
      slotsSpent: z.record(z.string(), spent).describe("Spent slots per spell level (`1` to `9`) and of pact magic (`PACT`)"),
      preparedSpells: z.record(z.string(), z.array(z.uuid())).describe("Prepared spells per `key` of the character's class"),
      concentration: z.strictObject({ spellAssetId: z.uuid(), level: spent.max(9) }).nullable(),
      coins: z.partialRecord(z.enum(CURRENCIES), spent),
    })
    .partial(),
});

/**
 * The live state of `character-states.json` (hit points, resources, slots, coins …) as part of a
 * whole campaign: stored as it was for the character built here, the content it names moved along
 * (resources of features, prepared spells, concentration); what didn't come along is left out.
 */
export function registerCharacterStatePart(importExport: ImportExportModuleDependencies, states: CharacterStateRepository): void {
  importExport.imports.registerCampaignPart({
    module: "characters",
    file: "character-states",
    schema: CharacterStateRecordSchema,
    references: [{ path: "characterId", names: "ROW", file: "characters" }, { path: "state.preparedSpells.<classKey>[]", names: "ASSET", types: ["SPELL"] }, { path: "state.concentration.spellAssetId", names: "ASSET", types: ["SPELL"] }],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        const characterId = refs.row("characters", record.characterId);
        if (!characterId) continue;
        try {
          await states.put(writer.db, {
            characterId,
            campaignId: writer.campaignId,
            state: movedState(storedStateOf(record.state as Partial<StoredCharacterState>), refs),
            actorId: writer.context.actorId,
          });
          written += 1;
        } catch (error) {
          warnFallback(error, "The live state of a character of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}

function movedState(state: StoredCharacterState, refs: CampaignPartRefs): StoredCharacterState {
  const resourcesSpent = Object.entries(state.resourcesSpent).flatMap(([key, spent]) => {
    const [featureAssetId, ...rest] = key.split(":");
    const moved = refs.asset(featureAssetId);

    return moved && rest.length > 0 ? [[`${moved}:${rest.join(":")}`, spent] as const] : [];
  });
  const preparedSpells = Object.fromEntries(
    Object.entries(state.preparedSpells).map(([classKey, spellIds]) => [
      classKey,
      spellIds.flatMap((spellId) => refs.asset(spellId) ?? []),
    ]),
  );
  const concentrationSpell = state.concentration ? refs.asset(state.concentration.spellAssetId) : null;

  return {
    ...state,
    resourcesSpent: Object.fromEntries(resourcesSpent),
    preparedSpells,
    concentration: state.concentration && concentrationSpell ? { ...state.concentration, spellAssetId: concentrationSpell } : null,
  };
}
