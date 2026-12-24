import { z } from "zod";

import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies, ImportRecord } from "#src/modules/import-export/index";
import { REPUTATION_NOTE_MAX_LENGTH, REPUTATION_SOURCES } from "#src/modules/reputation/domain/entities/ReputationTable";
import type { TakenOverEntry } from "#src/modules/reputation/service/ReputationService";
import type { TakeOverReputationUseCase } from "#src/modules/reputation/useCase/TakeOverReputationUseCase";

/** A change of an account; the points after each change are taken as written, never added up. */
const ReputationEntryRecordSchema = z.strictObject({
  id: z.string(),
  accountId: z.uuid(),
  sequence: z.number().int().describe("The order of the changes"),
  delta: z.number().int(),
  pointsAfter: z.number().int().min(-100).max(100).describe("The account's points after this change"),
  source: z.enum(REPUTATION_SOURCES),
  note: z.string().max(REPUTATION_NOTE_MAX_LENGTH).nullable().optional(),
  reversesEntryId: z.uuid().nullable().optional().describe("The `id` of the change this one takes back"),
  causedByEntryId: z.uuid().nullable().optional().describe("The `id` of the change this one was passed on from (`SHARE`)"),
  sourceAssetId: z.uuid().nullable().optional(),
  sourceKey: z.string().nullable().optional(),
});

/**
 * The group's reputation as part of a whole campaign: every account of `reputation-accounts.json`
 * for the content built for its subject, then every change of `reputation-entries.json` as it was
 * (in its order, sources and causes moved along). Nothing is booked again, passed on or pushed.
 */
export function registerReputationParts(importExport: ImportExportModuleDependencies, takeOver: TakeOverReputationUseCase): void {
  importExport.imports.registerCampaignPart({
    module: "reputation",
    file: "reputation-accounts",
    schema: z.strictObject({ id: z.string(), subjectAssetId: z.uuid() }),
    references: [{ path: "subjectAssetId", names: "ASSET", types: ["FACTION", "NPC", "LOCATION"] }],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        const subjectAssetId = refs.asset(record.subjectAssetId);
        if (!subjectAssetId || typeof record.id !== "string") continue;
        try {
          const ids = await takeOver.execute(writer.context, { campaignId: writer.campaignId, account: { id: record.id, subjectAssetId } });

          await refs.remember("reputation-accounts", record.id, ids.get(record.id) as string);
          written += 1;
        } catch (error) {
          warnFallback(error, "A reputation account of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });

  importExport.imports.registerCampaignPart({
    module: "reputation",
    file: "reputation-entries",
    schema: ReputationEntryRecordSchema,
    references: [{ path: "accountId", names: "ROW", file: "reputation-accounts" }, { path: "reversesEntryId", names: "ROW", file: "reputation-entries" }, { path: "causedByEntryId", names: "ROW", file: "reputation-entries" }, { path: "sourceAssetId", names: "ASSET", types: ["QUEST", "ENCOUNTER"] }],
    async write(writer, records, refs) {
      const entries = [...records].sort(bySequence).flatMap((record): TakenOverEntry[] => {
        const accountId = refs.row("reputation-accounts", record.accountId);
        const source = REPUTATION_SOURCES.find((candidate) => candidate === record.source);
        if (!accountId || !source || typeof record.id !== "string" || typeof record.delta !== "number" || typeof record.pointsAfter !== "number") return [];

        return [
          {
            id: record.id,
            accountId,
            delta: record.delta,
            pointsAfter: record.pointsAfter,
            source,
            note: typeof record.note === "string" ? record.note : null,
            reversesEntryId: idOf(record.reversesEntryId),
            causedByEntryId: idOf(record.causedByEntryId),
            sourceAssetId: refs.asset(record.sourceAssetId),
            sourceKey: typeof record.sourceKey === "string" ? record.sourceKey : null,
          },
        ];
      });
      if (entries.length === 0) return { written: 0, failed: 0 };

      try {
        await takeOver.execute(writer.context, { campaignId: writer.campaignId, entries });

        return { written: entries.length, failed: 0 };
      } catch (error) {
        // The accounts stand without their changes, at 0 points.
        warnFallback(error, "The reputation changes of a campaign import were refused", { campaignId: writer.campaignId });

        return { written: 0, failed: entries.length };
      }
    },
  });
}

function bySequence(first: ImportRecord, second: ImportRecord): number {
  return Number(first.sequence ?? 0) - Number(second.sequence ?? 0);
}

function idOf(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
