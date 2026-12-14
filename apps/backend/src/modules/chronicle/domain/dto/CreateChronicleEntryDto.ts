import type { z } from "zod";

import { ChronicleEntryBaseSchema } from "#src/modules/chronicle/domain/dto/BaseChronicleEntryDto";

/**
 * A written entry. Without `occurredAt` it happened now; without `sessionId` it belongs to the
 * session of that time (if any), `sessionId: null` puts it between the sessions. Game master only
 * unless `visibility` says `PLAYERS`.
 */
export const CreateChronicleEntrySchema = ChronicleEntryBaseSchema.pick({ text: true }).extend({
  kind: ChronicleEntryBaseSchema.shape.kind.default("NOTE"),
  occurredAt: ChronicleEntryBaseSchema.shape.occurredAt.optional(),
  sessionId: ChronicleEntryBaseSchema.shape.sessionId.optional(),
  subjectAssetId: ChronicleEntryBaseSchema.shape.subjectAssetId.default(null),
  visibility: ChronicleEntryBaseSchema.shape.visibility.default("GM_ONLY"),
  visibleTo: ChronicleEntryBaseSchema.shape.visibleTo.default(null),
  openThread: ChronicleEntryBaseSchema.shape.openThread.default(false),
});

export type CreateChronicleEntryDto = z.infer<typeof CreateChronicleEntrySchema>;
