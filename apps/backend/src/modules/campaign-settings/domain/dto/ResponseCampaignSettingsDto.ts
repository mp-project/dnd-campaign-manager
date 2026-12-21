import { z } from "zod";

import type { ContentLanguage } from "#core/content/language";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import type { CampaignSettingsRow } from "#src/modules/campaign-settings/domain/entities/CampaignSettingsTable";
import { contentFilterOf } from "#src/modules/campaign-settings/domain/ContentFilter";
import { gameTableSettingsOf } from "#src/modules/campaign-settings/domain/GameTableSettings";
import { partyOf } from "#src/modules/campaign-settings/domain/Party";
import { progressionOf } from "#src/modules/campaign-settings/domain/Progression";
import { playerRightsOf } from "#src/modules/campaign-settings/domain/PlayerRights";
import { reputationSettingsOf } from "#src/modules/campaign-settings/domain/ReputationSettings";
import { tableRulesOf, TableRulesSchema } from "#src/modules/campaign-settings/domain/TableRules";
import { unitsOf } from "#src/modules/campaign-settings/domain/Units";

/** The settings every member reads (players know their rights and the units); the house rules also as safe HTML. */
export const ResponseCampaignSettingsSchema = CampaignSettingsBaseSchema.extend({
  tableRules: TableRulesSchema.extend({ houseRulesHtml: z.string() }),
});

export type ResponseCampaignSettingsDto = z.infer<typeof ResponseCampaignSettingsSchema>;

export function toCampaignSettingsResponse(
  campaignId: string,
  row: CampaignSettingsRow | null,
  ownerLanguage: ContentLanguage | null,
): ResponseCampaignSettingsDto {
  const tableRules = tableRulesOf(row?.tableRules);

  return {
    campaignId,
    version: row?.version ?? 0,
    tableRules: { ...tableRules, houseRulesHtml: renderSafeMarkdown("MARKDOWN", tableRules.houseRules) },
    playerRights: playerRightsOf(row?.playerRights),
    units: unitsOf(row?.units),
    contentFilter: contentFilterOf(row?.contentFilter, ownerLanguage),
    reputation: reputationSettingsOf(row?.reputation),
    party: partyOf(row?.party),
    progression: progressionOf(row?.progression),
    gameTable: gameTableSettingsOf(row?.gameTable),
  };
}
