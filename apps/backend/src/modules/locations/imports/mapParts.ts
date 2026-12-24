import { LocationMarkerBaseSchema, LocationPositionBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationMapDto";
import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { CreateLocationMarkerUseCase } from "#src/modules/locations/useCase/CreateLocationMarkerUseCase";
import type { SaveLocationPositionsUseCase } from "#src/modules/locations/useCase/SaveLocationPositionsUseCase";

/** As many places as one save takes (`SaveLocationPositionsSchema`). */
const POSITIONS_PER_SAVE = 500;

/**
 * Places on the atlas and the board (`location-positions.json`) and numbered markers on maps
 * (`location-markers.json`), as part of a whole campaign once the places are there.
 */
export function registerMapParts(
  importExport: ImportExportModuleDependencies,
  useCases: { savePositions: SaveLocationPositionsUseCase; createMarker: CreateLocationMarkerUseCase },
): void {
  importExport.imports.registerCampaignPart({
    module: "locations",
    file: "location-positions",
    schema: LocationPositionBaseSchema.pick({ locationId: true, view: true, x: true, y: true }),
    references: [{ path: "locationId", names: "ROW", file: "locations" }],
    async write(writer, records, refs) {
      const byView = new Map<string, { locationId: string; position: { x: number; y: number }; expectedVersion: null }[]>();
      let failed = 0;

      for (const record of records) {
        const locationId = refs.row("locations", record.locationId);

        // Off the view, or a place that didn't come along: nothing to place.
        if (!locationId || typeof record.x !== "number" || typeof record.y !== "number" || typeof record.view !== "string") continue;
        byView.set(record.view, [...(byView.get(record.view) ?? []), { locationId, position: { x: record.x, y: record.y }, expectedVersion: null }]);
      }

      let written = 0;

      for (const [view, positions] of byView) {
        for (let start = 0; start < positions.length; start += POSITIONS_PER_SAVE) {
          const batch = positions.slice(start, start + POSITIONS_PER_SAVE);

          try {
            await useCases.savePositions.execute(writer.context, {
              campaignId: writer.campaignId,
              command: { view: view as never, positions: batch },
            });
            written += batch.length;
          } catch (error) {
            warnFallback(error, "A map entry of a campaign import was refused", { campaignId: writer.campaignId });
            failed += batch.length;
          }
        }
      }

      return { written, failed };
    },
  });

  importExport.imports.registerCampaignPart({
    module: "locations",
    file: "location-markers",
    schema: LocationMarkerBaseSchema.pick({ locationId: true, number: true, label: true, x: true, y: true }).extend({ targetAssetId: LocationMarkerBaseSchema.shape.targetAssetId.optional(), gmNote: LocationMarkerBaseSchema.shape.gmNote.optional(), showLabel: LocationMarkerBaseSchema.shape.showLabel.optional(), visibility: LocationMarkerBaseSchema.shape.visibility.optional() }),
    references: [{ path: "locationId", names: "ROW", file: "locations" }, { path: "targetAssetId", names: "ASSET", types: [] }],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;
      // In their numbers' order, so they are numbered as before where nothing is missing.
      const ordered = [...records].sort((first, second) => Number(first.number ?? 0) - Number(second.number ?? 0));

      for (const record of ordered) {
        const locationId = refs.row("locations", record.locationId);

        // A place that didn't come along: its markers are skipped.
        if (!locationId) continue;
        try {
          await useCases.createMarker.execute(writer.context, {
            campaignId: writer.campaignId,
            locationId,
            command: {
              label: String(record.label ?? ""),
              x: Number(record.x),
              y: Number(record.y),
              targetAssetId: refs.asset(record.targetAssetId),
              gmNote: typeof record.gmNote === "string" ? record.gmNote : null,
              showLabel: record.showLabel === true,
              visibility: record.visibility === "WITH_LOCATION" ? "WITH_LOCATION" : "GM_ONLY",
            },
          });
          await refs.written(record.id);
          written += 1;
        } catch (error) {
          warnFallback(error, "A map entry of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}
