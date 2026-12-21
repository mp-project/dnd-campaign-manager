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
import type { LocationType } from "#src/modules/locations/domain/dto/BaseLocationDto";
import { LOCATION_TYPES } from "#src/modules/locations/domain/entities/LocationsTable";
import { fitsIn, LOCATION_TYPE_LEVELS } from "#src/modules/locations/domain/LocationRules";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";
import type { CreateLocationUseCase } from "#src/modules/locations/useCase/CreateLocationUseCase";
import type { UpdateLocationUseCase } from "#src/modules/locations/useCase/UpdateLocationUseCase";

const SOUND = ["SOUND"] as const;

/** Where a place may lie, in the words of `LOCATION_TYPE_LEVELS`, for who writes a file. */
const PARENT_RULE = `The \`id\` of the larger place it lies in, or null. The parent's \`type\` must be of a lower level than the place's own, never of the same (no CAVE in a CAVE: use SUBAREA there); the one exception is a SITE in a DISTRICT, which is allowed. Levels: ${LOCATION_TYPES.map((type) => `${type} ${LOCATION_TYPE_LEVELS[type]}`).join(", ")}`;

/** The create command with the rule of `parentId` written out, for the import guide. */
const LocationRecordSchema = CreateLocationSchema.safeExtend({
  parentId: CreateLocationSchema.shape.parentId.describe(PARENT_RULE),
});

const isLocationType = (type: unknown): type is LocationType => LOCATION_TYPES.some((known) => known === type);

/** The place it lies in; one of the file whose kind can't hold this place is left out and noted. */
function parentOf(record: ImportRecord, refs: ImportRefs): string | null {
  const type = record.locationType ?? record.type;
  const parent = record.parentId == null ? undefined : refs.related("locations", (candidate) => candidate.id === record.parentId);
  const parentType = parent?.locationType ?? parent?.type;

  if (isLocationType(type) && isLocationType(parentType) && !fitsIn(type, parentType)) {
    refs.misfit("parentId");
    return null;
  }

  return refs.row("parentId", record.parentId);
}

/** A record of `locations.json` as the create command; ids of the file go through `refs`. */
function toCommand(record: ImportRecord, refs: ImportRefs) {
  return {
    ...assetFieldsOf(record),
    type: record.locationType ?? record.type,
    // A place's parent and the ends of its ways are rows of the same file.
    parentId: parentOf(record, refs),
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
      recordSchema: LocationRecordSchema,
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
