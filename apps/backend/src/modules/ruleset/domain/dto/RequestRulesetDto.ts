import { z } from "zod";

import { booleanQueryDto, paginationDto, uuidDto } from "#core/http/dto";
import { RulesetBaseSchema } from "#src/modules/ruleset/domain/dto/BaseRulesetDto";

const RulesetStatusSchema = RulesetBaseSchema.shape.status;

const RequestRulesetListFilterSchema = z.strictObject({
  code: RulesetBaseSchema.shape.code.optional(),
  status: RulesetStatusSchema.optional(),
  editionYear: RulesetBaseSchema.shape.editionYear.optional(),
  search: z.string().trim().min(1).max(120).optional(),
  includeArchived: booleanQueryDto.default(false),
});

export const RequestRulesetListQuerySchema =
  RequestRulesetListFilterSchema.merge(paginationDto);

export const RequestRulesetParamsSchema = z.strictObject({
  rulesetId: uuidDto,
});

export type RequestRulesetDto = {
  query: z.infer<typeof RequestRulesetListQuerySchema>;
  params: z.infer<typeof RequestRulesetParamsSchema>;
};
