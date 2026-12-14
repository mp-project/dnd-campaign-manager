import { type ActorsModuleDependencies, statBlockOfRecord } from "#src/modules/actors/index";
import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  textOf,
} from "#src/modules/import-export/index";
import { CreateNpcSchema } from "#src/modules/npcs/domain/dto/CreateNpcDto";
import type { NpcsService } from "#src/modules/npcs/service/NpcsService";
import type { CreateNpcUseCase } from "#src/modules/npcs/useCase/CreateNpcUseCase";
import type { UpdateNpcUseCase } from "#src/modules/npcs/useCase/UpdateNpcUseCase";

/** A record of `npcs.json`; its stat block is the record of `actors.json` of the same asset. */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  const statBlock = record.statBlock ?? statBlockOfRecord(refs.related("actors", (actor) => actor.assetId === record.assetId));

  return {
    ...assetFieldsOf(record),
    role: record.role ?? undefined,
    roleLabel: record.roleLabel ?? undefined,
    attitude: record.attitude ?? undefined,
    lifeStatus: record.lifeStatus ?? undefined,
    speciesAssetId: refs.asset("speciesAssetId", record.speciesAssetId, ["SPECIES"]) ?? undefined,
    speciesText: record.speciesText ?? undefined,
    locationAssetId: refs.asset("locationAssetId", record.locationAssetId, ["LOCATION"]) ?? undefined,
    epithet: record.epithet ?? undefined,
    appearance: record.appearance ?? undefined,
    voice: record.voice ?? undefined,
    description: textOf(record.description),
    gmNotes: record.gmNotes ?? undefined,
    secret: record.secret ?? undefined,
    level: record.level ?? undefined,
    statBlock: statBlock ?? undefined,
  };
}

const example: ImportRecord = {
  asset: { title: "Mira Sturmwind", summary: "Wirtin der Silbernen Taverne", status: "ACTIVE" },
  tags: ["Stadt"],
  role: "MERCHANT",
  roleLabel: "Wirtin",
  attitude: "FRIENDLY",
  lifeStatus: "ALIVE",
  speciesText: "Halbelfe",
  epithet: "Die Stimme des Marktes",
  appearance: "Rotes Haar, Lederschürze",
  voice: "Rau und herzlich",
  description: "Kennt jeden Reisenden beim Namen.",
  gmNotes: null,
  secret: null,
  level: null,
};

export function registerNpcImport(
  importExport: ImportExportModuleDependencies,
  service: NpcsService,
  actors: ActorsModuleDependencies["service"],
  useCases: { create: CreateNpcUseCase; update: UpdateNpcUseCase },
): void {
  importExport.imports.registerType(
    contentImportType({
      module: "npcs",
      file: "npcs",
      assetType: "NPC",
      schema: CreateNpcSchema,
      toCommand,
      example,
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      async update(writer, found, { statBlock, ...fields }) {
        const actor = statBlock ? (await actors.findByAssetIds(writer.db, [found.asset.id])).get(found.asset.id) : undefined;

        return useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          npcId: found.npc.id,
          command: {
            ...fields,
            ...(statBlock ? { statBlock: { ...statBlock, expectedVersion: actor?.version ?? null } } : {}),
            expectedVersion: found.npc.version,
            expectedAssetVersion: found.asset.version,
          },
        });
      },
    }),
  );
}
