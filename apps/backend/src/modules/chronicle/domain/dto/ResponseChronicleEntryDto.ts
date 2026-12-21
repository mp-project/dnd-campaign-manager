import { z } from "zod";

import { isoDateTimeDto, standardListResponseDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { ChronicleEntryBaseSchema } from "#src/modules/chronicle/domain/dto/BaseChronicleEntryDto";
import type { ChronicleEntryRow } from "#src/modules/chronicle/domain/entities/ChronicleEntriesTable";

/**
 * A chronicle entry. A written one carries its `text` and `textHtml` (rendered safely, mentions as
 * spans), a recorded one its `code` and `params`. Players get `visibleTo` as null: whom else an
 * entry is shown to isn't theirs to know.
 */
export const ResponseChronicleEntrySchema = ChronicleEntryBaseSchema.pick({
  id: true,
  sessionId: true,
  kind: true,
  occurredAt: true,
  params: true,
  subjectAssetId: true,
  visibility: true,
  visibleTo: true,
  openThread: true,
  resolvedAt: true,
}).extend({
  version: z.number().int().positive(),
  text: ChronicleEntryBaseSchema.shape.text.nullable(),
  textHtml: z.string().nullable(),
  code: ChronicleEntryBaseSchema.shape.code.nullable(),
  createdBy: uuidDto,
  updatedAt: isoDateTimeDto,
});

export const ResponseChronicleListSchema = standardListResponseDto(ResponseChronicleEntrySchema);

export type ResponseChronicleEntryDto = z.infer<typeof ResponseChronicleEntrySchema>;
export type ResponseChronicleListDto = z.infer<typeof ResponseChronicleListSchema>;

export function toChronicleEntryResponse(row: ChronicleEntryRow, options: { full: boolean }): ResponseChronicleEntryDto {
  return {
    id: row.id,
    version: row.version,
    sessionId: row.sessionId,
    kind: row.kind,
    occurredAt: row.occurredAt.toISOString(),
    text: row.text,
    textHtml: row.text === null ? null : renderSafeMarkdown("MARKDOWN", row.text),
    code: row.code,
    params: (row.params ?? {}) as ResponseChronicleEntryDto["params"],
    subjectAssetId: row.subjectAssetId,
    visibility: row.visibility,
    visibleTo: options.full ? row.visibleTo : null,
    openThread: row.openThread,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}
