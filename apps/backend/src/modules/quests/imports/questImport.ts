import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  listOf,
  rowsNaming,
  textOf,
} from "#src/modules/import-export/index";
import { CreateQuestSchema } from "#src/modules/quests/domain/dto/CreateQuestDto";
import type { QuestsService } from "#src/modules/quests/service/QuestsService";
import type { CreateQuestUseCase } from "#src/modules/quests/useCase/CreateQuestUseCase";
import type { UpdateQuestUseCase } from "#src/modules/quests/useCase/UpdateQuestUseCase";

const GIVERS = ["NPC", "FACTION"] as const;
const SUBJECTS = ["FACTION", "NPC", "LOCATION"] as const;
/** What a prerequisite of a kind names, and of which kinds of content. */
const PREREQUISITE_REFS: Record<string, { field: string; types: readonly string[] }> = {
  QUEST: { field: "questAssetId", types: ["QUEST"] },
  ITEM: { field: "itemAssetId", types: ["ITEM"] },
  REPUTATION: { field: "subjectAssetId", types: SUBJECTS },
};

/**
 * A record of `quests.json`. A quest comes in planned at its first run: its state in the other
 * campaign's game says nothing about this one.
 */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  const rewards = (typeof record.rewards === "object" && record.rewards !== null ? record.rewards : {}) as Record<string, unknown>;

  return {
    ...assetFieldsOf(record),
    type: record.type ?? undefined,
    giverAssetId: refs.asset("giverAssetId", record.giverAssetId, GIVERS) ?? undefined,
    handInAssetId: refs.asset("handInAssetId", record.handInAssetId, GIVERS) ?? undefined,
    locationAssetId: refs.asset("locationAssetId", record.locationAssetId, ["LOCATION"]) ?? undefined,
    description: textOf(record.description),
    gmNotes: record.gmNotes ?? undefined,
    goals: listOf(record.goals).map((goal) => ({ ...goal, done: false })),
    prerequisites: listOf(record.prerequisites).flatMap((prerequisite, index) => {
      const named = PREREQUISITE_REFS[String(prerequisite.kind)];

      if (!named) return [prerequisite];
      const id = refs.asset(`prerequisites.${index}.${named.field}`, prerequisite[named.field], named.types);

      return id ? [{ ...prerequisite, [named.field]: id }] : [];
    }),
    items: rowsNaming(refs, "items", record.items, "itemAssetId", ["ITEM"]),
    rewards: {
      ...rewards,
      items: rowsNaming(refs, "rewards.items", rewards.items, "itemAssetId", ["ITEM"]),
      reputation: rowsNaming(refs, "rewards.reputation", rewards.reputation, "subjectAssetId", SUBJECTS),
    },
    repeatable: record.repeatable ?? undefined,
    maxRuns: record.maxRuns ?? undefined,
  };
}

const example: ImportRecord = {
  asset: { title: "Öl für die Laternen", summary: "Die Wirtin braucht Lampenöl", status: "ACTIVE" },
  tags: ["Stadt"],
  type: "SIDE",
  giverAssetId: null,
  handInAssetId: null,
  locationAssetId: null,
  description: "Bringt drei Flaschen Öl vom Markt.",
  gmNotes: null,
  goals: [{ key: "g1", text: "Öl besorgen", done: false, optional: false, hidden: false }],
  prerequisites: [{ key: "p1", kind: "LEVEL", level: 2 }],
  items: [],
  rewards: { experience: 100, coins: [{ currency: "GP", amount: 5 }], items: [], other: null, reputation: [] },
  repeatable: false,
  maxRuns: null,
};

export function registerQuestImport(
  importExport: ImportExportModuleDependencies,
  service: QuestsService,
  useCases: { create: CreateQuestUseCase; update: UpdateQuestUseCase },
): void {
  importExport.imports.registerType(
    contentImportType({
      module: "quests",
      file: "quests",
      assetType: "QUEST",
      schema: CreateQuestSchema,
      toCommand,
      example,
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          questId: found.quest.id,
          command: { ...fields, expectedVersion: found.quest.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
