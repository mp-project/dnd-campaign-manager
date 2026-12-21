import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  REPUTATION_NOTE_MAX_LENGTH,
  REPUTATION_POINTS_MAX,
  REPUTATION_POINTS_MIN,
  REPUTATION_SOURCES,
} from "#src/modules/reputation/domain/entities/ReputationTable";
import { REPUTATION_SUBJECT_TYPES, REPUTATION_TIER_NAMES } from "#src/modules/reputation/domain/ReputationTiers";

export const ReputationPointsSchema = z.number().int().min(REPUTATION_POINTS_MIN).max(REPUTATION_POINTS_MAX);
export const ReputationTierSchema = z.enum(REPUTATION_TIER_NAMES);
export const ReputationSourceSchema = z.enum(REPUTATION_SOURCES);
export const ReputationSubjectTypeSchema = z.enum(REPUTATION_SUBJECT_TYPES);
/** A short reason, stored as typed (trimmed). */
export const ReputationNoteSchema = z.string().trim().min(1).max(REPUTATION_NOTE_MAX_LENGTH);

/** An account of the group's reputation with one faction, person or region. */
export const ReputationAccountBaseSchema = z.strictObject({
  id: uuidDto,
  campaignId: uuidDto,
  version: z.number().int().positive(),
  subjectAssetId: uuidDto,
  createdAt: isoDateTimeDto,
});

/** One change of an account; taking it back is another entry naming it. */
export const ReputationEntryBaseSchema = z.strictObject({
  id: uuidDto,
  accountId: uuidDto,
  delta: z.number().int().min(REPUTATION_POINTS_MIN - REPUTATION_POINTS_MAX).max(REPUTATION_POINTS_MAX - REPUTATION_POINTS_MIN),
  pointsAfter: ReputationPointsSchema,
  source: ReputationSourceSchema,
  note: z.string().max(REPUTATION_NOTE_MAX_LENGTH).nullable(),
  reversesEntryId: uuidDto.nullable(),
  causedByEntryId: uuidDto.nullable(),
  sourceAssetId: uuidDto.nullable(),
  sourceKey: z.string().max(80).nullable(),
  createdAt: isoDateTimeDto,
  createdBy: uuidDto,
});
