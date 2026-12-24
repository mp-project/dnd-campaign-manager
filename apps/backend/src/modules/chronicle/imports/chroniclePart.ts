import { z } from "zod";

import { CHRONICLE_ENTRY_KINDS, CHRONICLE_ENTRY_VISIBILITIES } from "#core/chronicle/fact";
import { warnFallback } from "#core/log/warnFallback";
import type { ChronicleEntriesRepository } from "#src/modules/chronicle/domain/repository/ChronicleEntriesRepository";
import { type CampaignPartRefs, type ImportExportModuleDependencies, isExportId } from "#src/modules/import-export/index";

const ChronicleEntryRecordSchema = z.strictObject({
  sessionId: z.uuid().nullable().optional(),
  kind: z.enum(CHRONICLE_ENTRY_KINDS),
  occurredAt: z.iso.datetime(),
  text: z.string().min(1).nullable().optional().describe("What happened; a hand-written entry has a text and no `code`"),
  code: z.string().nullable().optional().describe("Written by the app for events it noted itself, with `params`"),
  params: z.record(z.string(), z.unknown()).optional(),
  subjectAssetId: z.uuid().nullable().optional(),
  visibility: z.enum(CHRONICLE_ENTRY_VISIBILITIES).optional(),
  openThread: z.boolean().optional().describe("An open question the group hasn't answered yet"),
  resolvedAt: z.iso.datetime().nullable().optional(),
});

/**
 * The chronicle of `chronicle-entries.json` as part of a whole campaign: every entry as it was, in
 * the session built for its own (or between sessions), its subject and the content its sentence
 * names moved along (what didn't come along is named as unknown). Readers chosen by name were people
 * of the other campaign: such an entry is for every player.
 */
export function registerChroniclePart(importExport: ImportExportModuleDependencies, repository: ChronicleEntriesRepository): void {
  importExport.imports.registerCampaignPart({
    module: "chronicle",
    file: "chronicle-entries",
    schema: ChronicleEntryRecordSchema,
    references: [{ path: "sessionId", names: "ROW", file: "sessions" }, { path: "subjectAssetId", names: "ASSET", types: [] }],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        const kind = CHRONICLE_ENTRY_KINDS.find((candidate) => candidate === record.kind);
        const occurredAt = typeof record.occurredAt === "string" ? new Date(record.occurredAt) : null;
        const text = typeof record.text === "string" ? record.text : null;
        const code = typeof record.code === "string" ? record.code : null;
        if (!kind || !occurredAt || Number.isNaN(occurredAt.getTime()) || (text === null) === (code === null)) {
          failed += 1;
          continue;
        }
        try {
          await repository.create(writer.db, {
            campaignId: writer.campaignId,
            sessionId: refs.row("sessions", record.sessionId),
            kind,
            occurredAt,
            text,
            code,
            params: movedParams(record.params, refs),
            subjectAssetId: refs.asset(record.subjectAssetId),
            visibility: CHRONICLE_ENTRY_VISIBILITIES.find((candidate) => candidate === record.visibility) ?? "GM_ONLY",
            visibleTo: null,
            openThread: record.openThread === true,
            resolvedAt: typeof record.resolvedAt === "string" ? new Date(record.resolvedAt) : null,
            ...(writer.context.actorId ? { createdBy: writer.context.actorId } : {}),
          });
          await refs.written(record.id);
          written += 1;
        } catch (error) {
          warnFallback(error, "A chronicle entry of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}

function movedParams(value: unknown, refs: CampaignPartRefs): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};

  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, isExportId(item) ? refs.asset(item) : item]));
}
