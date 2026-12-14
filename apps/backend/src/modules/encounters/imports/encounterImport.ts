import { CreateEncounterSchema } from "#src/modules/encounters/domain/dto/CreateEncounterDto";
import type { EncountersService } from "#src/modules/encounters/service/EncountersService";
import type { CreateEncounterUseCase } from "#src/modules/encounters/useCase/CreateEncounterUseCase";
import type { UpdateEncounterUseCase } from "#src/modules/encounters/useCase/UpdateEncounterUseCase";
import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  rowsNaming,
  textOf,
} from "#src/modules/import-export/index";

/** A record of `encounters.json`; it comes in planned, whatever its state was in the other campaign. */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  const rewards = (typeof record.rewards === "object" && record.rewards !== null ? record.rewards : {}) as Record<string, unknown>;

  return {
    ...assetFieldsOf(record),
    type: record.type ?? undefined,
    locationAssetId: refs.asset("locationAssetId", record.locationAssetId, ["LOCATION"]) ?? undefined,
    opposingAlignment: record.opposingAlignment ?? undefined,
    triggerTiming: record.triggerTiming ?? undefined,
    triggerText: record.triggerText ?? undefined,
    playlistAssetId: refs.asset("playlistAssetId", record.playlistAssetId, ["PLAYLIST"]),
    soundAssetIds: refs.assets("soundAssetIds", record.soundAssetIds, ["SOUND"]),
    description: textOf(record.description),
    gmNotes: record.gmNotes ?? undefined,
    difficultyOverride: record.difficultyOverride ?? undefined,
    partySize: record.partySize ?? undefined,
    partyLevel: record.partyLevel ?? undefined,
    phases: record.phases ?? undefined,
    challenges: record.challenges ?? undefined,
    monsters: rowsNaming(refs, "monsters", record.monsters, "monsterAssetId", ["MONSTER"]),
    npcs: rowsNaming(refs, "npcs", record.npcs, "npcAssetId", ["NPC"]),
    rewards: {
      ...rewards,
      items: rowsNaming(refs, "rewards.items", rewards.items, "itemAssetId", ["ITEM"]),
      reputation: rowsNaming(refs, "rewards.reputation", rewards.reputation, "subjectAssetId", ["FACTION", "NPC", "LOCATION"]),
    },
    battlemap: record.battlemap ?? undefined,
  };
}

const example: ImportRecord = {
  asset: { title: "Hinterhalt am Nordtor", summary: "Goblins warten hinter den Kisten", status: "ACTIVE" },
  tags: ["Stadt"],
  type: "COMBAT",
  locationAssetId: null,
  opposingAlignment: null,
  triggerTiming: "ON_ENTER_LOCATION",
  triggerText: "Wenn die Gruppe das Tor erreicht",
  description: "",
  gmNotes: null,
  difficultyOverride: null,
  partySize: null,
  partyLevel: null,
  phases: [{ key: "phase_1", name: "Wachen am Tor", text: "Goblins lauern hinter den Kisten." }],
  challenges: [{ key: "check_1", name: "Den Hinterhalt bemerken", ability: "wis", skill: "perception", dc: 13, note: null }],
  monsters: [],
  npcs: [],
  rewards: { experienceFromMonsters: true, experience: null, coins: [{ currency: "SP", amount: "35" }], items: [], other: null, reputation: [] },
  playlistAssetId: null,
  soundAssetIds: [],
};

export function registerEncounterImport(
  importExport: ImportExportModuleDependencies,
  service: EncountersService,
  useCases: { create: CreateEncounterUseCase; update: UpdateEncounterUseCase },
): void {
  importExport.imports.registerType(
    contentImportType({
      module: "encounters",
      file: "encounters",
      assetType: "ENCOUNTER",
      schema: CreateEncounterSchema,
      toCommand,
      example,
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          encounterId: found.encounter.id,
          command: { ...fields, expectedVersion: found.encounter.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
