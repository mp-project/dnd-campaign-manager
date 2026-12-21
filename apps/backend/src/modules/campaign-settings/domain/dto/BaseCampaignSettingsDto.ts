import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ContentFilterSchema } from "#src/modules/campaign-settings/domain/ContentFilter";
import { GameTableSettingsSchema } from "#src/modules/campaign-settings/domain/GameTableSettings";
import { PartySchema } from "#src/modules/campaign-settings/domain/Party";
import { ProgressionSchema } from "#src/modules/campaign-settings/domain/Progression";
import { PlayerRightsSchema } from "#src/modules/campaign-settings/domain/PlayerRights";
import { ReputationSettingsSchema } from "#src/modules/campaign-settings/domain/ReputationSettings";
import { TableRulesSchema } from "#src/modules/campaign-settings/domain/TableRules";
import { UnitsSchema } from "#src/modules/campaign-settings/domain/Units";

/**
 * All campaign settings with their rules. `version` is 0 while nothing was stored (every section
 * has its defaults); writes send it back as `expectedVersion`.
 */
export const CampaignSettingsBaseSchema = z.strictObject({
  campaignId: uuidDto,
  version: z.number().int().nonnegative(),
  tableRules: TableRulesSchema,
  playerRights: PlayerRightsSchema,
  units: UnitsSchema,
  contentFilter: ContentFilterSchema,
  reputation: ReputationSettingsSchema,
  party: PartySchema,
  progression: ProgressionSchema,
  gameTable: GameTableSettingsSchema,
});
