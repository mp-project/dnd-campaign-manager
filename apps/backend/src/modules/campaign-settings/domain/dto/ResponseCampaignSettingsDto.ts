import { z } from "zod";

import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import type { CampaignSettingsRow } from "#src/modules/campaign-settings/domain/entities/CampaignSettingsTable";
import { tableRulesOf, TableRulesSchema } from "#src/modules/campaign-settings/domain/TableRules";

/** The settings every member reads; the house rules also as safe HTML (`SafeHtml`). */
export const ResponseCampaignSettingsSchema = CampaignSettingsBaseSchema.extend({
  tableRules: TableRulesSchema.extend({ houseRulesHtml: z.string() }),
});

export type ResponseCampaignSettingsDto = z.infer<typeof ResponseCampaignSettingsSchema>;

export function toCampaignSettingsResponse(
  campaignId: string,
  row: CampaignSettingsRow | null,
): ResponseCampaignSettingsDto {
  const tableRules = tableRulesOf(row?.tableRules);

  return {
    campaignId,
    version: row?.version ?? 0,
    tableRules: { ...tableRules, houseRulesHtml: renderSafeMarkdown("MARKDOWN", tableRules.houseRules) },
  };
}
