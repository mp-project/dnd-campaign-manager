import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ASSET_STATUSES } from "#src/modules/assets/domain/entities/AssetsTable";
import {
  ReputationAccountBaseSchema,
  ReputationEntryBaseSchema,
  ReputationPointsSchema,
  ReputationSubjectTypeSchema,
  ReputationTierSchema,
} from "#src/modules/reputation/domain/dto/BaseReputationDto";
import type { ReputationAccountRow, ReputationEntryRow } from "#src/modules/reputation/domain/repository/ReputationRepository";
import { tierOf } from "#src/modules/reputation/domain/ReputationTiers";

/** Whom the account is with, by its current name and status. */
const ReputationSubjectSchema = z.strictObject({
  assetId: uuidDto,
  type: ReputationSubjectTypeSchema,
  name: z.string(),
  status: z.enum(ASSET_STATUSES),
  /** For places: their kind (`WORLD` or `REGION`). */
  locationType: z.string().nullable(),
});

export type ReputationSubjectDto = z.infer<typeof ReputationSubjectSchema>;

const ResponseReputationEntrySchema = ReputationEntryBaseSchema.extend({
  /** The entry that took this one back, if any. */
  reversedByEntryId: uuidDto.nullable(),
});

export type ResponseReputationEntryDto = z.infer<typeof ResponseReputationEntrySchema>;

const ResponseReputationAccountSchema = ReputationAccountBaseSchema.extend({
  subject: ReputationSubjectSchema,
  points: ReputationPointsSchema,
  tier: ReputationTierSchema,
  entryCount: z.number().int().nonnegative(),
  lastEntry: ResponseReputationEntrySchema.nullable(),
  /** Points after the newest entries (at most 12), oldest first. */
  trend: z.array(ReputationPointsSchema),
});

export type ResponseReputationAccountDto = z.infer<typeof ResponseReputationAccountSchema>;

export const ResponseReputationAccountListSchema = z.strictObject({
  data: z.array(ResponseReputationAccountSchema),
});

/** An account with every change, newest first. */
export const ResponseReputationAccountDetailSchema = ResponseReputationAccountSchema.extend({
  entries: z.array(ResponseReputationEntrySchema),
});

export type ResponseReputationAccountDetailDto = z.infer<typeof ResponseReputationAccountDetailSchema>;

/** The newest changes of a campaign, each with its subject. */
export const ResponseReputationEntryListSchema = z.strictObject({
  data: z.array(ResponseReputationEntrySchema.extend({ subject: ReputationSubjectSchema })),
});

/** What the reading needs besides the account row. */
type AccountSummary = {
  entryCount: number;
  /** Newest first, at most the trend's length. */
  newest: ReputationEntryRow[];
};

export function toReputationEntryResponse(
  entry: ReputationEntryRow,
  reversedBy: ReadonlyMap<string, string>,
): ResponseReputationEntryDto {
  return {
    id: entry.id,
    accountId: entry.accountId,
    delta: entry.delta,
    pointsAfter: entry.pointsAfter,
    source: entry.source,
    note: entry.note,
    reversesEntryId: entry.reversesEntryId,
    reversedByEntryId: reversedBy.get(entry.id) ?? null,
    createdAt: entry.createdAt.toISOString(),
    createdBy: entry.createdBy,
  };
}

export function toReputationAccountResponse(
  account: ReputationAccountRow,
  subject: ReputationSubjectDto,
  summary: AccountSummary,
  reversedBy: ReadonlyMap<string, string>,
): ResponseReputationAccountDto {
  const [last] = summary.newest;
  const points = last?.pointsAfter ?? 0;

  return {
    id: account.id,
    campaignId: account.campaignId,
    version: account.version,
    subjectAssetId: account.subjectAssetId,
    createdAt: account.createdAt.toISOString(),
    subject,
    points,
    tier: tierOf(points),
    entryCount: summary.entryCount,
    lastEntry: last ? toReputationEntryResponse(last, reversedBy) : null,
    trend: summary.newest.map((entry) => entry.pointsAfter).reverse(),
  };
}
