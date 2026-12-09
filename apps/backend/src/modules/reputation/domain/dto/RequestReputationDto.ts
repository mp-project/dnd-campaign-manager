import { z } from "zod";

import { enumListQueryDto, uuidDto } from "#core/http/dto";
import { ReputationSubjectTypeSchema } from "#src/modules/reputation/domain/dto/BaseReputationDto";

export const RequestReputationParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestReputationAccountParamsSchema = RequestReputationParamsSchema.extend({ accountId: uuidDto });

export const RequestReputationEntryParamsSchema = RequestReputationAccountParamsSchema.extend({ entryId: uuidDto });

/** Accounts by the kind of their subject (several values) or of one subject (its asset). */
export const RequestReputationAccountsQuerySchema = z.strictObject({
  subjectType: enumListQueryDto(ReputationSubjectTypeSchema).optional(),
  subjectAssetId: uuidDto.optional(),
});

export const RequestReputationEntriesQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(5),
});
