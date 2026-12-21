import { z } from "zod";

import type { GameTableRepository } from "#src/modules/game-table/domain/repository/GameTableRepository";
import { dateOf } from "#src/modules/game-table/imports/visitPart";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";

const ArrivalRecordSchema = z.strictObject({
  sequence: z.number().int().describe("The order of the arrivals; the last one of a character is where it is"),
  sessionId: z.uuid().nullable().optional(),
  characterAssetId: z.uuid(),
  locationAssetId: z.uuid().nullable().describe("`null`: where the character is isn't known any more"),
  arrivedAt: z.iso.datetime(),
});

/**
 * Where the characters went (`game-table-arrivals.json`) as part of a whole campaign; arrivals of
 * characters or at places that didn't come along are skipped.
 */
export function registerArrivalPart(importExport: ImportExportModuleDependencies, repository: GameTableRepository): void {
  importExport.imports.registerCampaignPart({
    module: "game-table",
    file: "game-table-arrivals",
    schema: ArrivalRecordSchema,
    references: [
      { path: "characterAssetId", names: "ASSET", types: ["PLAYER_CHARACTER"] },
      { path: "locationAssetId", names: "ASSET", types: ["LOCATION"] },
      { path: "sessionId", names: "ROW", file: "sessions" },
    ],
    async write(writer, records, refs) {
      let failed = 0;
      const rows = [...records]
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))
        .flatMap((record) => {
          const characterAssetId = refs.asset(record.characterAssetId);
          const locationAssetId = refs.asset(record.locationAssetId);
          const arrivedAt = dateOf(record.arrivedAt);

          if (!characterAssetId || (record.locationAssetId && !locationAssetId)) return [];
          if (!arrivedAt) {
            failed += 1;
            return [];
          }
          return [
            {
              campaignId: writer.campaignId,
              sessionId: refs.row("sessions", record.sessionId),
              characterAssetId,
              locationAssetId,
              arrivedAt,
            },
          ];
        });

      await repository.createArrivals(writer.db, rows);

      return { written: rows.length, failed };
    },
  });
}
