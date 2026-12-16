import { warnFallback } from "#core/log/warnFallback";
import { storedStateOf, type StoredCharacterState } from "#src/modules/characters/domain/CharacterState";
import type { CharacterStateRepository } from "#src/modules/characters/domain/repository/CharacterStateRepository";
import type { CampaignPartRefs, ImportExportModuleDependencies } from "#src/modules/import-export/index";

/**
 * The live state of `character-states.json` (hit points, resources, slots, coins …) as part of a
 * whole campaign: stored as it was for the character built here, the content it names moved along
 * (resources of features, prepared spells, concentration); what didn't come along is left out.
 */
export function registerCharacterStatePart(importExport: ImportExportModuleDependencies, states: CharacterStateRepository): void {
  importExport.imports.registerCampaignPart({
    module: "characters",
    file: "character-states",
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
