import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  CHRONICLE_ENTRY_KINDS,
  CHRONICLE_ENTRY_VISIBILITIES,
  CHRONICLE_TEXT_MAX_LENGTH,
} from "#src/modules/chronicle/domain/entities/ChronicleEntriesTable";

export const ChronicleEntryKindSchema = z.enum(CHRONICLE_ENTRY_KINDS);
const ChronicleEntryVisibilitySchema = z.enum(CHRONICLE_ENTRY_VISIBILITIES);

/** At most this many players named for one entry (a campaign has no more members). */
const CHRONICLE_VISIBLE_TO_MAX = 50;

/**
 * All fields of a chronicle entry with their validation rules. Request and response DTOs derive
 * from it via `pick`.
 */
export const ChronicleEntryBaseSchema = z.strictObject({
  id: uuidDto,
  campaignId: uuidDto,
  /** The session it happened in; null: between the sessions. */
  sessionId: uuidDto.nullable(),
  kind: ChronicleEntryKindSchema,
  occurredAt: isoDateTimeDto,
  /** A written entry (Markdown with mentions); recorded ones carry `code` instead. */
  text: z.string().trim().min(1).max(CHRONICLE_TEXT_MAX_LENGTH),
  /** What was recorded (`quest.state`, `character.damage` …); the app writes the sentence. */
  code: z.string().min(1).max(80),
  /** Codes, numbers and ids of a recorded entry, never text. */
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  /** The content the entry is about: players read the entry only while they read that. */
  subjectAssetId: uuidDto.nullable(),
  visibility: ChronicleEntryVisibilitySchema,
  /** With `PLAYERS`: only these players; null: every player. */
  visibleTo: z.array(uuidDto).min(1).max(CHRONICLE_VISIBLE_TO_MAX).nullable(),
  openThread: z.boolean(),
  resolvedAt: isoDateTimeDto.nullable(),
});
