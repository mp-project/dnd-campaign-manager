import { CreateFactionSchema } from "#src/modules/factions/domain/dto/CreateFactionDto";
import type { FactionsService } from "#src/modules/factions/service/FactionsService";
import type { CreateFactionUseCase } from "#src/modules/factions/useCase/CreateFactionUseCase";
import type { UpdateFactionUseCase } from "#src/modules/factions/useCase/UpdateFactionUseCase";
import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  textOf,
} from "#src/modules/import-export/index";

/** A record of `factions.json`; members and relationships are links and stay behind. */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  return {
    ...assetFieldsOf(record),
    type: record.type,
    state: record.state ?? undefined,
    seatLocationAssetId: refs.asset("seatLocationAssetId", record.seatLocationAssetId, ["LOCATION"]) ?? undefined,
    approxMembers: record.approxMembers ?? undefined,
    epithet: record.epithet ?? undefined,
    emblem: record.emblem ?? undefined,
    motto: record.motto ?? undefined,
    goals: textOf(record.goals),
    description: textOf(record.description),
    gmNotes: record.gmNotes ?? undefined,
    secret: record.secret ?? undefined,
  };
}

const example: ImportRecord = {
  asset: { title: "Die Nordwache", summary: "Hüter des Nordtors", status: "ACTIVE" },
  tags: ["Stadt"],
  type: "GUARD",
  state: "ACTIVE",
  seatLocationAssetId: null,
  approxMembers: 40,
  epithet: "Schild der Stadt",
  emblem: "Ein silberner Turm auf Blau",
  motto: "Wir wachen.",
  goals: "Hält **Ordnung** am Nordtor.",
  description: "",
  gmNotes: null,
  secret: null,
};

export function registerFactionImport(
  importExport: ImportExportModuleDependencies,
  service: FactionsService,
  useCases: { create: CreateFactionUseCase; update: UpdateFactionUseCase },
): void {
  importExport.imports.registerType(
    contentImportType({
      module: "factions",
      file: "factions",
      assetType: "FACTION",
      schema: CreateFactionSchema,
      toCommand,
      example,
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          factionId: found.faction.id,
          command: { ...fields, expectedVersion: found.faction.version, expectedAssetVersion: found.asset.version },
        }),
    }),
  );
}
