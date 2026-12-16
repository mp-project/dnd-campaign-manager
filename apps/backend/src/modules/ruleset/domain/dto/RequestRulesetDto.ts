import { z } from "zod";

import { limitDto, uuidDto } from "#core/http/dto";
import { RulesetBaseSchema } from "#src/modules/ruleset/domain/dto/BaseRulesetDto";

const RulesetStatusSchema = RulesetBaseSchema.shape.status;

const RequestRulesetListFilterSchema = z.strictObject({
  code: RulesetBaseSchema.shape.code.optional(),
  status: RulesetStatusSchema.optional(),
  editionYear: RulesetBaseSchema.shape.editionYear.optional(),
});

export const RequestRulesetListQuerySchema =
  RequestRulesetListFilterSchema.merge(limitDto);

export const RequestRulesetParamsSchema = z.strictObject({
  rulesetId: uuidDto,
});

export type RequestRulesetDto = {
  query: z.infer<typeof RequestRulesetListQuerySchema>;
  params: z.infer<typeof RequestRulesetParamsSchema>;
};
