import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";
import type { GameTableRepository } from "#src/modules/game-table/domain/repository/GameTableRepository";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";

const VisitRecordSchema = z.strictObject({
  id: z.uuid().optional(),
  sequence: z.number().int().describe("The order the scenes were played in"),
  sessionId: z.uuid().nullable().optional(),
  sectionId: z.uuid(),
  outcomeKey: z.string().nullable().optional().describe("`key` of the scene's outcome"),
  doneStepKeys: z.array(z.string()).optional().describe("`key` of each step of the scene that is done"),
  appliedEffectKeys: z.array(z.string()).optional().describe("`key` of each effect of the scene taken over already"),
  offPlan: z.boolean().optional().describe("The group came here by no way of the storyline"),
  previousVisitId: z.uuid().nullable().optional().describe("The `id` of the record the group came from"),
  enteredAt: z.iso.datetime(),
  leftAt: z.iso.datetime().nullable().optional().describe("Left out for the scene the group is in, at most one"),
});

/**
 * The playthrough of `game-table-visits.json` as part of a whole campaign: which scenes were played,
 * in order, with their outcomes; scenes that didn't come along are skipped.
 */
export function registerVisitPart(importExport: ImportExportModuleDependencies, repository: GameTableRepository): void {
  importExport.imports.registerCampaignPart({
    module: "game-table",
    file: "game-table-visits",
    schema: VisitRecordSchema,
    references: [
      { path: "sectionId", names: "ROW", file: "storyline-sections" },
      { path: "sessionId", names: "ROW", file: "sessions" },
    ],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;
      let current = await repository.findCurrentVisit(writer.db, writer.campaignId);

      for (const record of [...records].sort((a, b) => Number(a.sequence) - Number(b.sequence))) {
        const sectionId = refs.row("storyline-sections", record.sectionId);
        const section = refs.record("storyline-sections", record.sectionId);
        const storylineId = refs.row("storylines", section?.storylineId);
        const sectionAssetId = refs.asset(section?.assetId);
        const enteredAt = dateOf(record.enteredAt);

        if (!sectionId || !storylineId || !sectionAssetId) continue;
        if (!enteredAt) {
          failed += 1;
          continue;
        }
        try {
          const visit = await repository.createVisit(writer.db, {
            campaignId: writer.campaignId,
            sessionId: refs.row("sessions", record.sessionId),
            sectionId,
            storylineId,
            sectionAssetId,
            outcomeKey: typeof record.outcomeKey === "string" ? record.outcomeKey : null,
            doneStepKeys: keysOf(record.doneStepKeys),
            appliedEffectKeys: keysOf(record.appliedEffectKeys),
            offPlan: record.offPlan === true,
            previousVisitId: refs.row("game-table-visits", record.previousVisitId),
            enteredAt,
            leftAt: dateOf(record.leftAt) ?? (current ? enteredAt : null),
          });

          if (!visit.leftAt) current = visit;
          await refs.remember("game-table-visits", record.id, visit.id);
          written += 1;
        } catch (error) {
          warnFallback(error, "A scene of a campaign import's playthrough was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}

function keysOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((key) => typeof key === "string") : [];
}

/** A time of the file; null when it is missing or no time. */
export function dateOf(value: unknown): Date | null {
  const date = typeof value === "string" ? new Date(value) : null;

  return date && !Number.isNaN(date.getTime()) ? date : null;
}
