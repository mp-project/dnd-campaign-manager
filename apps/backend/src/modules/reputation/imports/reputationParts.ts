import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies, ImportRecord } from "#src/modules/import-export/index";
import { REPUTATION_SOURCES } from "#src/modules/reputation/domain/entities/ReputationTable";
import type { TakenOverEntry } from "#src/modules/reputation/service/ReputationService";
import type { TakeOverReputationUseCase } from "#src/modules/reputation/useCase/TakeOverReputationUseCase";

/**
 * The group's reputation as part of a whole campaign: every account of `reputation-accounts.json`
 * for the content built for its subject, then every change of `reputation-entries.json` as it was
 * (in its order, sources and causes moved along). Nothing is booked again, passed on or pushed.
 */
export function registerReputationParts(importExport: ImportExportModuleDependencies, takeOver: TakeOverReputationUseCase): void {
  importExport.imports.registerCampaignPart({
    module: "reputation",
    file: "reputation-accounts",
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        const subjectAssetId = refs.asset(record.subjectAssetId);
        if (!subjectAssetId || typeof record.id !== "string") continue;
        try {
          const ids = await takeOver.execute(writer.context, { campaignId: writer.campaignId, account: { id: record.id, subjectAssetId } });

          refs.remember("reputation-accounts", record.id, ids.get(record.id) as string);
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
