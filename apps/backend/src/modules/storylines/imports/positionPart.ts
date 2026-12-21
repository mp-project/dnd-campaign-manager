import { z } from "zod";

import { SaveStorylinePositionsSchema, StorylinePositionSchema } from "#src/modules/storylines/domain/dto/SaveStorylinePositionsDto";
import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { STORYLINE_POSITIONS_MAX } from "#src/modules/storylines/domain/entities/StorylinesTable";
import type { SaveStorylinePositionsUseCase } from "#src/modules/storylines/useCase/SaveStorylinePositionsUseCase";

/**
 * Where scenes lie on the canvas (`storyline-section-positions.json`), as part of a whole campaign
 * once the scenes are there: one save per storyline and view.
 */
export function registerStorylinePositionPart(importExport: ImportExportModuleDependencies, save: SaveStorylinePositionsUseCase): void {
  importExport.imports.registerCampaignPart({
    module: "storylines",
    file: "storyline-section-positions",
    schema: StorylinePositionSchema.extend({
      view: SaveStorylinePositionsSchema.shape.view.describe("`BOARD`: the whole storyline; `FOCUS`: one act"),
      x: z.number().describe("Left edge of the card in pixels at 100 %; a card is 280 wide"),
      y: z.number().describe("Upper edge of the card in pixels at 100 %; a card is 240 high"),
    }),
    references: [{ path: "sectionId", names: "ROW", file: "storyline-sections" }],
    async write(writer, records, refs) {
      const groups = new Map<string, { storylineId: string; view: string; positions: { sectionId: string; x: number; y: number }[] }>();
      let failed = 0;

      for (const record of records) {
        const sectionId = refs.row("storyline-sections", record.sectionId);
        const storylineId = refs.row("storylines", refs.record("storyline-sections", record.sectionId)?.storylineId);

        // A scene that didn't come along: its place is skipped.
        if (!sectionId || !storylineId || typeof record.view !== "string" || typeof record.x !== "number" || typeof record.y !== "number") continue;
        const key = `${storylineId}:${record.view}`;
        const group = groups.get(key) ?? { storylineId, view: record.view, positions: [] };

        group.positions.push({ sectionId, x: record.x, y: record.y });
        groups.set(key, group);
      }

      let written = 0;

      for (const group of groups.values()) {
        const positions = group.positions.slice(0, STORYLINE_POSITIONS_MAX);

        try {
          await save.execute(writer.context, {
            campaignId: writer.campaignId,
            storylineId: group.storylineId,
            command: { view: group.view as never, positions },
          });
          written += positions.length;
          failed += group.positions.length - positions.length;
        } catch (error) {
          warnFallback(error, "Scene positions of a campaign import were refused", { campaignId: writer.campaignId });
          failed += group.positions.length;
        }
      }

      return { written, failed };
    },
  });
}
