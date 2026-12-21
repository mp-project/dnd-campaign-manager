import { type ActorsModuleDependencies, statBlockOfRecord } from "#src/modules/actors/index";
import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  rowsNaming,
  textOf,
} from "#src/modules/import-export/index";
import { CreateMonsterSchema } from "#src/modules/monsters/domain/dto/CreateMonsterDto";
import type { MonstersService } from "#src/modules/monsters/service/MonstersService";
import type { CreateMonsterUseCase } from "#src/modules/monsters/useCase/CreateMonsterUseCase";
import type { UpdateMonsterUseCase } from "#src/modules/monsters/useCase/UpdateMonsterUseCase";

/** A record of `monsters.json`; its stat block is the record of `actors.json` it names (`actorId`). */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  const statBlock = record.statBlock ?? statBlockOfRecord(refs.related("actors", (actor) => actor.id === record.actorId));
  const loot = (typeof record.loot === "object" && record.loot !== null ? record.loot : {}) as Record<string, unknown>;

  return {
    ...assetFieldsOf(record),
    challengeRating: record.challengeRating ?? undefined,
    experiencePoints: record.experiencePoints ?? undefined,
    habitats: record.habitats ?? undefined,
    epithet: record.epithet ?? undefined,
    description: textOf(record.description),
    gmNotes: record.gmNotes ?? undefined,
    loot: { ...loot, items: rowsNaming(refs, "loot.items", loot.items, "itemAssetId", ["ITEM"]) },
    knowledge: record.knowledge ?? undefined,
    revealedSections: record.revealedSections ?? undefined,
    statBlock: statBlock ?? undefined,
  };
}

const example: ImportRecord = {
  asset: { title: "Höhlenspinne", summary: "Lauert in dunklen Gängen", status: "ACTIVE" },
  tags: ["Höhle"],
  challengeRating: "1",
  experiencePoints: null,
  habitats: ["UNDERDARK"],
  epithet: "Achtbeinige Lauerin",
  description: "Spinnt Netze über die Gänge.",
  gmNotes: null,
  loot: { coins: [{ currency: "SP", amount: "2d6" }], items: [] },
  knowledge: "APPEARANCE",
  revealedSections: [],
  statBlock: {
    size: "LARGE",
    creatureType: "BEAST",
    abilities: { str: { score: 14 }, dex: { score: 16 }, con: { score: 12 }, int: { score: 2 }, wis: { score: 11 }, cha: { score: 4 } },
    speeds: [{ mode: "WALK", feet: 30, hover: false }, { mode: "CLIMB", feet: 30, hover: false }],
  },
};

export function registerMonsterImport(
  importExport: ImportExportModuleDependencies,
  service: MonstersService,
  actors: ActorsModuleDependencies["service"],
  useCases: { create: CreateMonsterUseCase; update: UpdateMonsterUseCase },
): void {
  importExport.imports.registerType(
    contentImportType({
      module: "monsters",
      file: "monsters",
      assetType: "MONSTER",
      schema: CreateMonsterSchema,
      toCommand,
      example,
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      async update(writer, found, { statBlock, ...fields }) {
        const actor = (await actors.findByAssetIds(writer.db, [found.asset.id])).get(found.asset.id);

        return useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          monsterId: found.monster.id,
          command: {
            ...fields,
            ...(actor ? { statBlock: { ...statBlock, expectedVersion: actor.version } } : {}),
            expectedVersion: found.monster.version,
            expectedAssetVersion: found.asset.version,
          },
        });
      },
    }),
  );
}
