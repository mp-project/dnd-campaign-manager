import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
  type ImportRecord,
  type ImportRefs,
  listOf,
  textOf,
} from "#src/modules/import-export/index";
import { CreateLocationSchema } from "#src/modules/locations/domain/dto/CreateLocationDto";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";
import type { CreateLocationUseCase } from "#src/modules/locations/useCase/CreateLocationUseCase";
import type { UpdateLocationUseCase } from "#src/modules/locations/useCase/UpdateLocationUseCase";

const SOUND = ["SOUND"] as const;

/** A record of `locations.json` as the create command; ids of the file go through `refs`. */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  return {
    ...assetFieldsOf(record),
    type: record.locationType ?? record.type,
    // A place's parent and the ends of its ways are rows of the same file.
    parentId: refs.row("parentId", record.parentId),
    accessibility: record.accessibility ?? undefined,
    accessCondition: record.accessCondition ?? undefined,
    epithet: record.epithet ?? undefined,
    condition: record.condition ?? undefined,
    description: textOf(record.description),
    gmNotes: record.gmNotes ?? undefined,
    secret: record.secret ?? undefined,
    connections: listOf(record.connections).flatMap((connection, index) => {
      const targetId = refs.row(`connections.${index}.targetId`, connection.targetId);

      return targetId ? [{ ...connection, targetId }] : [];
    }),
    ambienceAssetIds: refs.assets("ambienceAssetIds", record.ambienceAssetIds, SOUND),
  };
}

const example: ImportRecord = {
  id: "1",
  asset: { title: "Die Silberne Taverne", summary: "Ein Gasthaus am Marktplatz", status: "ACTIVE" },
  tags: ["Stadt"],
  locationType: "BUILDING",
  parentId: null,
  accessibility: "OPEN",
  accessCondition: null,
  epithet: "Wo jeder Reisende rastet",
  condition: "INTACT",
  description: "Ein **warmes** Gasthaus mit Kamin.",
  gmNotes: null,
  secret: null,
  connections: [],
  ambienceAssetIds: [],
};

export function registerLocationImport(
  importExport: ImportExportModuleDependencies,
  service: LocationsService,
  useCases: { create: CreateLocationUseCase; update: UpdateLocationUseCase },
): void {
  importExport.imports.registerType(
    contentImportType({
      module: "locations",
      file: "locations",
      assetType: "LOCATION",
      schema: CreateLocationSchema,
      toCommand,
      example,
      create: useCases.create,
      find: async (db, assetId) => (await service.repository.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.update.execute(writer.context, {
          campaignId: writer.campaignId,
          locationId: found.location.id,
          command: { ...fields, expectedVersion: found.location.version, expectedAssetVersion: found.asset.version },
        }),
      rowIdsOf: (db, assetIds) => service.repository.findIdsByAssetIds(db, assetIds),
    }),
  );
}
